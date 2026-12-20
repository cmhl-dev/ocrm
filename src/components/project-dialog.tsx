import { useEffect, useState } from "react";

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
import { projectsApi, useContacts, useProjects } from "@/lib/data";
import { useDroits } from "@/lib/espace";
import { aujourdhui, PROJECT_COLORS, PROJECT_STATUSES, type Project } from "@/lib/projets";
import { lireNombre, nombreEnSaisie } from "@/lib/saisie";
import { contactName } from "@/lib/solo";
import { cn } from "@/lib/utils";
import { notifySuccess } from "@/lib/notify";
import { AvisEntretemps } from "@/components/avis-entretemps";
import { champsModifies, useFicheOuverte } from "@/hooks/useFicheOuverte";
import { FormError } from "@/components/form-error";

export function ProjectDialog({
  open,
  onOpenChange,
  project: projectRecu,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  project?: Project | null;
}) {
  const { data: contacts = [] } = useContacts();
  const { data: liste } = useProjects();
  // La fiche telle qu'à l'ouverture : les mises à jour en direct ne doivent
  // jamais réinitialiser une saisie en cours.
  const { fiche: project, entretemps } = useFicheOuverte(open, projectRecu, liste);
  const create = projectsApi.useCreate();
  const update = projectsApi.useUpdate();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [contactId, setContactId] = useState("aucun");
  const [status, setStatus] = useState<string>("en_cours");
  const [color, setColor] = useState(0);
  const [startsOn, setStartsOn] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [budget, setBudget] = useState("");
  const { peutModifier, voitFinances } = useDroits();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(project?.name ?? "");
    setDescription(project?.description ?? "");
    setContactId(project?.contact_id ?? "aucun");
    setStatus(project?.status ?? "en_cours");
    setColor(project?.color ?? 0);
    setStartsOn(project?.starts_on ?? "");
    setDueOn(project?.due_on ?? "");
    setBudget(project?.budget_ht != null ? nombreEnSaisie(project.budget_ht) : "");
    setError(null);
  }, [open, project]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Donnez un nom au projet.");
    if (startsOn && dueOn && dueOn < startsOn) {
      return setError("L'échéance ne peut pas précéder le début.");
    }

    // Un budget illisible est signalé : l'enregistrer comme « vide » effaçait
    // en silence le budget déjà saisi.
    const montant = budget.trim() ? lireNombre(budget) : null;
    if (budget.trim() && (montant === null || montant < 0)) {
      return setError("Budget illisible : écrivez-le en chiffres, par exemple 3 300.");
    }
    const values = {
      name: name.trim().slice(0, 120),
      description: description.trim().slice(0, 2000) || null,
      contact_id: contactId === "aucun" ? null : contactId,
      status,
      color,
      starts_on: startsOn || null,
      due_on: dueOn || null,
      // Un projet terminé porte sa date de clôture ; la rouvrir l'efface.
      completed_on: status === "termine" ? (project?.completed_on ?? aujourdhui()) : null,
      budget_ht: montant,
    };

    try {
      if (project) {
        await update.mutateAsync({ id: project.id, values: champsModifies(values, project) });
        notifySuccess("Projet mis à jour");
      } else {
        await create.mutateAsync(values);
        notifySuccess("Projet créé");
      }
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{project ? "Modifier le projet" : "Nouveau projet"}</DialogTitle>
          <DialogDescription>
            Un projet rassemble ses tâches, ses rendez-vous et son argent.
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
            <div className="space-y-1.5">
              <Label htmlFor="p-nom">Nom</Label>
              <Input
                id="p-nom"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Identité visuelle — Atelier Marchand"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Client</Label>
                <Select value={contactId} onValueChange={setContactId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="aucun">Aucun</SelectItem>
                    {contacts.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {contactName(c)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Statut</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROJECT_STATUSES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="p-debut">Début</Label>
                <Input
                  id="p-debut"
                  type="date"
                  value={startsOn}
                  onChange={(e) => setStartsOn(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="p-echeance">Échéance</Label>
                <Input
                  id="p-echeance"
                  type="date"
                  value={dueOn}
                  onChange={(e) => setDueOn(e.target.value)}
                />
              </div>
            </div>

            {voitFinances && (
              <div className="space-y-1.5">
                <Label htmlFor="p-budget">Budget convenu</Label>
                <Input
                  id="p-budget"
                  inputMode="decimal"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="en euros — facultatif"
                />
                <p className="text-xs text-muted-foreground">
                  Sert à comparer ce qui est prévu à ce qui est réellement encaissé.
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Couleur</Label>
              {/* Une palette fermée, pas un sélecteur libre : ces teintes se
                comportent dans les deux thèmes et restent distinguables en
                vision des couleurs déficiente. */}
              <div className="flex flex-wrap gap-2">
                {PROJECT_COLORS.map((c, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setColor(i)}
                    aria-label={`Couleur ${i + 1}`}
                    aria-pressed={color === i}
                    className={cn(
                      "size-8 rounded-full border-2 transition-transform",
                      c.dot,
                      color === i ? "scale-110 border-foreground" : "border-transparent",
                    )}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="p-notes">Description</Label>
              <Textarea
                id="p-notes"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Périmètre, livrables, conditions particulières…"
              />
            </div>

            <AvisEntretemps entretemps={update.isPending ? null : entretemps} />
            <FormError>{error}</FormError>

            <DialogFooter className={peutModifier ? "" : "hidden"}>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Annuler
              </Button>
              <Button type="submit" disabled={create.isPending || update.isPending}>
                {project ? "Enregistrer" : "Créer le projet"}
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
