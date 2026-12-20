import { useEffect, useMemo, useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TagInput } from "@/components/tag-input";
import { contactsApi, useContacts } from "@/lib/data";
import { useDroits } from "@/lib/espace";
import { collectTags } from "@/lib/tags";
import { CATEGORIES, type Contact } from "@/lib/solo";
import { notifySuccess, notifyError } from "@/lib/notify";
import { AvisEntretemps } from "@/components/avis-entretemps";
import { champsModifies, useFicheOuverte } from "@/hooks/useFicheOuverte";
import { FormError } from "@/components/form-error";

/** Postes fréquents chez les interlocuteurs d'un indépendant. */
const COMMON_ROLES = [
  "Gérant",
  "Fondateur",
  "Fondatrice",
  "Directeur",
  "Directrice",
  "Directeur artistique",
  "Directrice artistique",
  "Responsable communication",
  "Responsable marketing",
  "Responsable achats",
  "Chef de projet",
  "Assistant",
  "Assistante",
  "Comptable",
  "Expert-comptable",
  "Développeur",
  "Développeuse",
  "Graphiste",
];

const empty = {
  first_name: "",
  last_name: "",
  company: "",
  job_title: "",
  email: "",
  phone: "",
  address: "",
  website: "",
  category: "prospect",
  notes: "",
};

export function ContactDialog({
  open,
  onOpenChange,
  contact: contactRecu,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  contact?: Contact | null;
}) {
  const { peutModifier } = useDroits();
  const [form, setForm] = useState(empty);
  const [tags, setTags] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { data: liste } = useContacts();
  const contacts = useMemo(() => liste ?? [], [liste]);
  // La fiche telle qu'à l'ouverture : les mises à jour en direct ne doivent
  // jamais réinitialiser une saisie en cours.
  const { fiche: contact, entretemps } = useFicheOuverte(open, contactRecu, liste);
  const create = contactsApi.useCreate();
  const update = contactsApi.useUpdate();

  // Vocabulaire déjà employé, proposé à la saisie pour éviter les doublons.
  const knownTags = useMemo(() => collectTags(contacts), [contacts]);

  const knownRoles = useMemo(() => {
    const seen = new Set(COMMON_ROLES);
    for (const c of contacts) if (c.job_title) seen.add(c.job_title);
    return [...seen].sort((a, b) => a.localeCompare(b, "fr"));
  }, [contacts]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setTags(contact?.tags ?? []);
    setForm(
      contact
        ? {
            first_name: contact.first_name ?? "",
            last_name: contact.last_name ?? "",
            company: contact.company ?? "",
            job_title: contact.job_title ?? "",
            email: contact.email ?? "",
            phone: contact.phone ?? "",
            address: contact.address ?? "",
            website: contact.website ?? "",
            category: contact.category,
            notes: contact.notes ?? "",
          }
        : empty,
    );
  }, [open, contact]);

  const set = (k: keyof typeof empty, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    // Sans nom ni entreprise, le contact s'afficherait comme une ligne vide.
    if (!form.last_name.trim() && !form.first_name.trim() && !form.company.trim()) {
      return setError("Renseignez au moins un nom ou une entreprise.");
    }
    const values = {
      ...form,
      category: form.category as Contact["category"],
      tags,
    };
    try {
      if (contact) {
        await update.mutateAsync({ id: contact.id, values: champsModifies(values, contact) });
        notifySuccess("Contact mis à jour");
      } else {
        await create.mutateAsync(values);
        notifySuccess("Contact ajouté");
      }
      onOpenChange(false);
    } catch (err) {
      notifyError("Enregistrement impossible", { description: (err as Error).message });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{contact ? "Modifier le contact" : "Nouveau contact"}</DialogTitle>
          <DialogDescription>
            Renseignez les informations de votre contact professionnel.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          {/* Lecteur : tout est consultable, rien n'est modifiable. */}
          <fieldset disabled={!peutModifier} className="contents">
            {!peutModifier && (
              <p className="rounded-lg bg-secondary/70 px-3 py-2 text-xs text-muted-foreground">
                Lecture seule : votre rôle dans cet espace ne permet pas de modifier.
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="c-first">Prénom</Label>
                <Input
                  id="c-first"
                  value={form.first_name}
                  onChange={(e) => set("first_name", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="c-last">Nom</Label>
                <Input
                  id="c-last"
                  value={form.last_name}
                  onChange={(e) => set("last_name", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="c-company">Entreprise</Label>
                <Input
                  id="c-company"
                  value={form.company}
                  onChange={(e) => set("company", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="c-job">Poste</Label>
                <Input
                  id="c-job"
                  list="c-job-suggestions"
                  value={form.job_title}
                  onChange={(e) => set("job_title", e.target.value)}
                  placeholder="Gérant, Chef de projet..."
                />
                <datalist id="c-job-suggestions">
                  {knownRoles.map((r) => (
                    <option key={r} value={r} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-2">
                <Label htmlFor="c-email">E-mail</Label>
                <Input
                  id="c-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="c-phone">Téléphone</Label>
                <Input
                  id="c-phone"
                  value={form.phone}
                  onChange={(e) => set("phone", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="c-website">Site web</Label>
                <Input
                  id="c-website"
                  value={form.website}
                  onChange={(e) => set("website", e.target.value)}
                  placeholder="https://"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="c-cat">Catégorie</Label>
                <Select value={form.category} onValueChange={(v) => set("category", v)}>
                  <SelectTrigger id="c-cat">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-address">Adresse</Label>
              <Input
                id="c-address"
                value={form.address}
                onChange={(e) => set("address", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-tags">Étiquettes</Label>
              <TagInput id="c-tags" value={tags} onChange={setTags} suggestions={knownTags} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-notes">Notes</Label>
              <Textarea
                id="c-notes"
                rows={4}
                value={form.notes}
                onChange={(e) => set("notes", e.target.value)}
              />
            </div>
            <AvisEntretemps entretemps={update.isPending ? null : entretemps} />
            <FormError>{error}</FormError>
            <DialogFooter className={peutModifier ? "" : "hidden"}>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Annuler
              </Button>
              <Button type="submit" disabled={create.isPending || update.isPending}>
                {contact ? "Enregistrer" : "Ajouter le contact"}
              </Button>
            </DialogFooter>
          </fieldset>
          {!peutModifier && (
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Fermer
              </Button>
            </DialogFooter>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
