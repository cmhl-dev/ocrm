import { useEffect, useState } from "react";
import { Copy, Trash2 } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import { tasksApi, useContacts, useProjects, useTasks } from "@/lib/data";
import { useDroits } from "@/lib/espace";
import { useAuth } from "@/hooks/useAuth";
import { AUCUN, ChampResponsable, Historique } from "@/components/equipe-ui";
import { dureeEnSaisie, lireDureeMinutes } from "@/lib/saisie";
import { PRIORITIES, STATUSES, contactName, type Task } from "@/lib/solo";
import { notifySuccess, notifyError } from "@/lib/notify";
import { AvisEntretemps } from "@/components/avis-entretemps";
import { champsModifies, useFicheOuverte } from "@/hooks/useFicheOuverte";
import { FormError } from "@/components/form-error";

const isoDay = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const shiftDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return isoDay(d);
};

/** Échéances proposées en un clic. */
const DUE_PRESETS = [
  { label: "Aujourd'hui", value: () => shiftDays(0) },
  { label: "Demain", value: () => shiftDays(1) },
  { label: "Dans 3 jours", value: () => shiftDays(3) },
  { label: "Dans une semaine", value: () => shiftDays(7) },
] as const;

export function TaskDialog({
  open,
  onOpenChange,
  task: taskRecu,
  defaultContactId,
  defaultStatus,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  task?: Task | null | undefined;
  defaultContactId?: string | undefined;
  defaultStatus?: Task["status"] | undefined;
}) {
  const { peutModifier, estEquipe } = useDroits();
  const { user } = useAuth();
  const { data: contacts = [] } = useContacts();
  const { data: liste } = useTasks();
  // La fiche telle qu'à l'ouverture : les mises à jour en direct ne doivent
  // jamais réinitialiser une saisie en cours.
  const { fiche: task, entretemps } = useFicheOuverte(open, taskRecu, liste);
  const { data: projets = [] } = useProjects();
  const create = tasksApi.useCreate();
  const update = tasksApi.useUpdate();
  const remove = tasksApi.useRemove();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<string>("moyenne");
  const [status, setStatus] = useState<string>("a_faire");
  const [contactId, setContactId] = useState<string>("none");
  const [responsable, setResponsable] = useState<string>(AUCUN);
  const [estimate, setEstimate] = useState("");
  const [projectId, setProjectId] = useState("aucun");
  const [detailsOuverts, setDetailsOuverts] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setTitle(task?.title ?? "");
    setDescription(task?.description ?? "");
    setDueDate(task?.due_date ?? "");
    setPriority(task?.priority ?? "moyenne");
    setStatus(task?.status ?? defaultStatus ?? "a_faire");
    setContactId(task?.contact_id ?? defaultContactId ?? "none");
    // Nouvelle tâche dans une équipe : attribuée par défaut à qui la crée.
    setResponsable(task ? (task.assigned_to ?? AUCUN) : (user?.id ?? AUCUN));
    setEstimate(task?.estimated_minutes ? dureeEnSaisie(task.estimated_minutes) : "");
    setProjectId(task?.project_id ?? "aucun");
    // À la modification on déplie : masquer des valeurs déjà renseignées
    // laisserait croire qu'elles ont disparu.
    setDetailsOuverts(Boolean(task));
  }, [open, task, defaultContactId, defaultStatus, user?.id]);

  /** « 1,5 » ou « 1h30 » → 90 minutes. Champ vide : pas d'estimation. */
  function estimateMinutes(saisie: string): number | null {
    const minutes = lireDureeMinutes(saisie);
    if (minutes === null || minutes <= 0) return null;
    return Math.max(1, minutes);
  }

  /**
   * Une charge saisie mais illisible (« environ 2 jours ») est signalée :
   * l'enregistrer comme vide effaçait en silence l'estimation existante.
   */
  function erreurDeSaisie(): string | null {
    if (!title.trim()) return "Donnez un titre à la tâche.";
    if (estimate.trim() && estimateMinutes(estimate) === null) {
      return "Charge illisible : indiquez des heures, par exemple 1,5 ou 1h30.";
    }
    return null;
  }

  function buildValues() {
    return {
      title: title.trim(),
      description: description || null,
      due_date: dueDate || null,
      priority: priority as Task["priority"],
      status: status as Task["status"],
      contact_id: contactId === "none" ? null : contactId,
      // Saisi en heures, stocké en minutes : une tâche d'un quart d'heure
      // existe, et l'entier évite d'arbitrer un arrondi en base.
      estimated_minutes: estimateMinutes(estimate),
      project_id: projectId === "aucun" ? null : projectId,
      // Le responsable n'a de sens que dans un espace d'équipe.
      ...(estEquipe ? { assigned_to: responsable === AUCUN ? null : responsable } : {}),
      // On ne réécrit l'horodatage d'achèvement que si l'état change vraiment :
      // rouvrir puis réenregistrer une tâche terminée effaçait sa date d'origine.
      completed_at:
        status === "terminee"
          ? ((task?.status === "terminee" ? task.completed_at : null) ?? new Date().toISOString())
          : null,
    };
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const probleme = erreurDeSaisie();
    if (probleme) {
      // La charge vit dans « Plus d'options » : on déplie pour montrer le champ fautif.
      setDetailsOuverts(true);
      return setError(probleme);
    }
    try {
      if (task) {
        await update.mutateAsync({
          id: task.id,
          values: champsModifies(buildValues(), task),
        });
        notifySuccess("Tâche mise à jour");
      } else {
        await create.mutateAsync(buildValues());
        notifySuccess("Tâche créée");
      }
      onOpenChange(false);
    } catch (err) {
      notifyError("Enregistrement impossible", { description: (err as Error).message });
    }
  }

  async function duplicate() {
    const probleme = erreurDeSaisie();
    if (probleme) return setError(probleme);
    try {
      const values = buildValues();
      await create.mutateAsync({
        ...values,
        title: `${values.title} (copie)`,
        status: "a_faire",
        completed_at: null,
      });
      notifySuccess("Tâche dupliquée");
      onOpenChange(false);
    } catch (err) {
      notifyError("Duplication impossible", { description: (err as Error).message });
    }
  }

  async function handleDelete() {
    if (!task) return;
    try {
      await remove.mutateAsync(task.id);
      setConfirmDelete(false);
      onOpenChange(false);
      notifySuccess("Tâche supprimée");
    } catch (err) {
      notifyError("Suppression impossible", { description: (err as Error).message });
    }
  }

  const busy = create.isPending || update.isPending || remove.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{task ? "Modifier la tâche" : "Nouvelle tâche"}</DialogTitle>
          <DialogDescription>Ajoutez une tâche à votre liste de travail.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          {/* Lecteur : tout est consultable, rien n'est modifiable. */}
          <fieldset disabled={!peutModifier} className="contents">
            {!peutModifier && (
              <p className="rounded-lg bg-secondary/70 px-3 py-2 text-xs text-muted-foreground">
                Lecture seule : votre rôle dans cet espace ne permet pas de modifier.
              </p>
            )}
            <div className="space-y-2">
              <Label htmlFor="t-title">Titre</Label>
              <Input
                id="t-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Envoyer le devis..."
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="t-due">Échéance</Label>
                <Input
                  id="t-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {DUE_PRESETS.map((p) => {
                    const v = p.value();
                    return (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => setDueDate(v)}
                        className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                          dueDate === v
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                  {dueDate ? (
                    <button
                      type="button"
                      onClick={() => setDueDate("")}
                      className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted"
                    >
                      Sans échéance
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Saisir une tâche, c'est le plus souvent un titre et une date. Les
              six autres champs restent à portée, sans peser sur ce cas-là. */}
            <details
              open={detailsOuverts}
              onToggle={(e) => setDetailsOuverts((e.currentTarget as HTMLDetailsElement).open)}
              className="rounded-2xl border border-border"
            >
              <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
                {detailsOuverts ? "Moins d'options" : "Plus d'options"}
              </summary>
              {/* L'enfant direct de `details` ne doit porter aucune classe de
                `display` : elle écraserait la règle du navigateur qui masque le
                contenu replié, et les champs resteraient visibles. */}
              <div className="border-t border-border p-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="t-priority">Priorité</Label>
                    <Select value={priority} onValueChange={setPriority}>
                      <SelectTrigger id="t-priority">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PRIORITIES.map((p) => (
                          <SelectItem key={p.value} value={p.value}>
                            {p.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Projet</Label>
                    <Select value={projectId} onValueChange={setProjectId}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="aucun">Aucun</SelectItem>
                        {projets
                          .filter((p) => p.status === "en_cours" || p.id === task?.project_id)
                          .map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="t-estimate">Charge estimée</Label>
                    <Input
                      id="t-estimate"
                      value={estimate}
                      onChange={(e) => setEstimate(e.target.value)}
                      inputMode="decimal"
                      placeholder="en heures — ex. 1,5"
                    />
                    <p className="text-xs text-muted-foreground">
                      Facultatif. Alimente le plan de charge.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="t-status">Statut</Label>
                    <Select value={status} onValueChange={setStatus}>
                      <SelectTrigger id="t-status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUSES.map((s) => (
                          <SelectItem key={s.value} value={s.value}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <ChampResponsable
                    id="t-responsable"
                    value={responsable}
                    onChange={setResponsable}
                  />
                  <div className="space-y-2">
                    <Label htmlFor="t-contact">Contact lié</Label>
                    <Select value={contactId} onValueChange={setContactId}>
                      <SelectTrigger id="t-contact">
                        <SelectValue placeholder="Aucun" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Aucun</SelectItem>
                        {contacts.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {contactName(c)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="t-desc">Description</Label>
                    <Textarea
                      id="t-desc"
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </details>
            <AvisEntretemps entretemps={busy ? null : entretemps} />
            <FormError>{error}</FormError>

            {task && <Historique fiche={task} />}
            <DialogFooter className={peutModifier ? "gap-2 sm:justify-between" : "hidden"}>
              <div className="flex gap-1">
                {task ? (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Dupliquer"
                      title="Dupliquer"
                      onClick={duplicate}
                      disabled={busy}
                    >
                      <Copy className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Supprimer"
                      title="Supprimer"
                      onClick={() => setConfirmDelete(true)}
                      disabled={busy}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </>
                ) : null}
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Annuler
                </Button>
                <Button type="submit" disabled={busy}>
                  {task ? "Enregistrer" : "Créer la tâche"}
                </Button>
              </div>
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

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette tâche ?</AlertDialogTitle>
            <AlertDialogDescription>
              « {task?.title} » sera définitivement supprimée. Cette action est irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Supprimer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
