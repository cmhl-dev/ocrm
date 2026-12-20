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
import { transactionsApi, useContacts, useProjects, useTransactions } from "@/lib/data";
import { useDroits } from "@/lib/espace";
import { TX_CATEGORIES, TX_DIRECTIONS, contactName, type Transaction } from "@/lib/solo";
import { notifySuccess } from "@/lib/notify";
import { aujourdhui as today } from "@/lib/projets";
import { lireNombre, nombreEnSaisie } from "@/lib/saisie";
import { AvisEntretemps } from "@/components/avis-entretemps";
import { champsModifies, useFicheOuverte } from "@/hooks/useFicheOuverte";
import { FormError } from "@/components/form-error";

export function TransactionDialog({
  open,
  onOpenChange,
  transaction: transactionRecu,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  transaction?: Transaction | null;
}) {
  const { peutModifier } = useDroits();
  const { data: contacts = [] } = useContacts();
  const { data: liste } = useTransactions();
  // La fiche telle qu'à l'ouverture : les mises à jour en direct ne doivent
  // jamais réinitialiser une saisie en cours.
  const { fiche: transaction, entretemps } = useFicheOuverte(open, transactionRecu, liste);
  const { data: projets = [] } = useProjects();
  const create = transactionsApi.useCreate();
  const update = transactionsApi.useUpdate();

  const [direction, setDirection] = useState<string>("recu");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<string>("autre");
  const [occurredOn, setOccurredOn] = useState(today());
  const [paymentMethod, setPaymentMethod] = useState("");
  const [contactId, setContactId] = useState("aucun");
  const [projectId, setProjectId] = useState("aucun");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDirection(transaction?.direction ?? "recu");
    setLabel(transaction?.label ?? "");
    setAmount(transaction ? nombreEnSaisie(transaction.amount) : "");
    setCategory(transaction?.category ?? "autre");
    setOccurredOn(transaction?.occurred_on ?? today());
    setPaymentMethod(transaction?.payment_method ?? "");
    setContactId(transaction?.contact_id ?? "aucun");
    setProjectId(transaction?.project_id ?? "aucun");
    setDescription(transaction?.description ?? "");
    setError(null);
  }, [open, transaction]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim()) return setError("Indiquez un libellé.");
    if (!amount.trim()) return setError("Indiquez un montant.");
    // « 1 250,50 » s'écrit comme il s'affiche : espaces et virgule acceptés.
    const value = lireNombre(amount);
    if (value === null) {
      return setError("Montant illisible : écrivez-le en chiffres, par exemple 1 250,50.");
    }
    if (value <= 0) return setError("Indiquez un montant supérieur à 0.");
    if (!occurredOn) return setError("Indiquez une date.");

    const values = {
      direction: direction as Transaction["direction"],
      label: label.trim().slice(0, 120),
      amount: Math.round(value * 100) / 100,
      category: category as Transaction["category"],
      occurred_on: occurredOn,
      payment_method: paymentMethod.trim().slice(0, 60) || null,
      contact_id: contactId === "aucun" ? null : contactId,
      project_id: projectId === "aucun" ? null : projectId,
      description: description.trim().slice(0, 1000) || null,
    };

    try {
      if (transaction) {
        await update.mutateAsync({
          id: transaction.id,
          values: champsModifies(values, transaction),
        });
        notifySuccess("Opération mise à jour");
      } else {
        // La devise n'est fixée qu'à la création : modifier une opération
        // importée dans une autre devise ne doit pas la réétiqueter en euros.
        await create.mutateAsync({ ...values, currency: "EUR" });
        notifySuccess("Opération enregistrée");
      }
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    }
  }

  const pending = create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{transaction ? "Modifier l'opération" : "Nouvelle opération"}</DialogTitle>
          <DialogDescription>
            Enregistrez une somme reçue ou payée pour suivre votre trésorerie.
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
                <Label>Sens</Label>
                <Select value={direction} onValueChange={setDirection}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TX_DIRECTIONS.map((d) => (
                      <SelectItem key={d.value} value={d.value}>
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="tx-amount">Montant (€)</Label>
                <Input
                  id="tx-amount"
                  inputMode="decimal"
                  placeholder="1200"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="tx-label">Libellé</Label>
              <Input
                id="tx-label"
                maxLength={120}
                placeholder="Acompte identité visuelle"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Catégorie</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TX_CATEGORIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="tx-date">Date</Label>
                <Input
                  id="tx-date"
                  type="date"
                  value={occurredOn}
                  onChange={(e) => setOccurredOn(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="tx-method">Moyen de paiement</Label>
                <Input
                  id="tx-method"
                  maxLength={60}
                  placeholder="Virement, carte, Stripe…"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Contact lié</Label>
                <Select value={contactId} onValueChange={setContactId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Aucun" />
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
            </div>

            <div className="space-y-2">
              <Label>Projet</Label>
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger aria-label="Projet">
                  <SelectValue placeholder="Aucun" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="aucun">Aucun</SelectItem>
                  {projets.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Rattachée à un projet, l'opération compte dans sa marge et son reste à encaisser.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="tx-desc">Notes</Label>
              <Textarea
                id="tx-desc"
                rows={3}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <AvisEntretemps entretemps={pending ? null : entretemps} />
            <FormError>{error}</FormError>

            <DialogFooter className={peutModifier ? "" : "hidden"}>
              <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                Annuler
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Enregistrement…" : "Enregistrer"}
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
