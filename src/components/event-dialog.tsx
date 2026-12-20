import { useEffect, useRef, useState } from "react";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { eventsApi, useContacts, useEvents, useProjects } from "@/lib/data";
import { useDroits } from "@/lib/espace";
import { useAuth } from "@/hooks/useAuth";
import { AUCUN, ChampResponsable, Historique } from "@/components/equipe-ui";
import { finOccupee } from "@/lib/agenda";
import { EVENT_TYPES, contactName, type EventRow } from "@/lib/solo";
import { notifySuccess, notifyError } from "@/lib/notify";
import { AvisEntretemps } from "@/components/avis-entretemps";
import { champsModifies, useFicheOuverte } from "@/hooks/useFicheOuverte";
import { FormError } from "@/components/form-error";

const pad = (n: number) => String(n).padStart(2, "0");

const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/**
 * Heure de départ proposée. Si l'appelant fournit un jour porteur d'une heure
 * (clic sur un créneau de la vue semaine), on la respecte ; sinon 9 h — ou, si
 * c'est aujourd'hui et que 9 h est passé, la prochaine heure pleine.
 */
const defaultStart = (day?: Date) => {
  const d = day ? new Date(day) : new Date();
  if (!day || (d.getHours() === 0 && d.getMinutes() === 0)) {
    const ici = new Date();
    const aujourdhui = d.toDateString() === ici.toDateString();
    d.setHours(aujourdhui ? Math.min(23, Math.max(9, ici.getHours() + 1)) : 9, 0, 0, 0);
  }
  d.setSeconds(0, 0);
  return toLocalInput(d.toISOString());
};

/**
 * Un champ de date en cours de saisie (segment effacé, bouton « Effacer »)
 * vaut "" : aucune de ces fonctions ne doit lever d'erreur sur une valeur
 * illisible, sans quoi c'est toute la page qui tombe.
 */
const shiftMinutes = (value: string, minutes: number) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime()) || !Number.isFinite(minutes)) return value;
  d.setMinutes(d.getMinutes() + minutes);
  return toLocalInput(d.toISOString());
};

/** Partie « jour » (AAAA-MM-JJ) d'une valeur de champ local, ou "" si elle est vide. */
const jourDe = (value: string) => (/^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : "");

/** Durées proposées en un clic, en minutes. */
const DURATIONS = [
  { label: "30 min", minutes: 30 },
  { label: "1 h", minutes: 60 },
  { label: "1 h 30", minutes: 90 },
  { label: "2 h", minutes: 120 },
  { label: "Demi-journée", minutes: 240 },
] as const;

/**
 * Jours affichés pour un événement « journée entière ». Le dernier est le
 * dernier réellement occupé : un agent ou un autre calendrier note souvent
 * « du 24 à 0 h au 25 à 0 h », ce qui ne couvre que le 24.
 */
const joursAffiches = (e: EventRow) => ({
  du: jourDe(toLocalInput(e.starts_at)),
  au: jourDe(toLocalInput(finOccupee(e).toISOString())),
});

const minutesBetween = (a: string, b: string) =>
  Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);

export function EventDialog({
  open,
  onOpenChange,
  event: eventRecu,
  defaultDay,
  defaultContactId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  event?: EventRow | null | undefined;
  defaultDay?: Date | undefined;
  defaultContactId?: string | undefined;
}) {
  const { peutModifier, estEquipe } = useDroits();
  const { user } = useAuth();
  const { data: contacts = [] } = useContacts();
  const { data: liste } = useEvents();
  // La fiche telle qu'à l'ouverture : les mises à jour en direct ne doivent
  // jamais réinitialiser une saisie en cours.
  const { fiche: event, entretemps } = useFicheOuverte(open, eventRecu, liste);
  const { data: projets = [] } = useProjects();
  const create = eventsApi.useCreate();
  const update = eventsApi.useUpdate();
  const remove = eventsApi.useRemove();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [start, setStart] = useState(defaultStart());
  const [end, setEnd] = useState(shiftMinutes(defaultStart(), 60));
  const [allDay, setAllDay] = useState(false);
  const [location, setLocation] = useState("");
  const [type, setType] = useState<string>("rdv_client");
  const [contactId, setContactId] = useState<string>("none");
  const [projectId, setProjectId] = useState<string>("none");
  const [responsable, setResponsable] = useState<string>(AUCUN);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Déplacer le début conserve la durée au lieu de la réinitialiser à une heure.
  const duration = useRef(60);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (event) {
      setTitle(event.title);
      setDescription(event.description ?? "");
      setStart(toLocalInput(event.starts_at));
      setEnd(event.all_day ? `${joursAffiches(event).au}T23:59` : toLocalInput(event.ends_at));
      setAllDay(event.all_day);
      setLocation(event.location ?? "");
      setType(event.type);
      setContactId(event.contact_id ?? "none");
      setProjectId(event.project_id ?? "none");
      setResponsable(event.assigned_to ?? AUCUN);
      duration.current = Math.max(
        15,
        minutesBetween(toLocalInput(event.starts_at), toLocalInput(event.ends_at)),
      );
    } else {
      const s = defaultStart(defaultDay);
      setTitle("");
      setDescription("");
      setStart(s);
      setEnd(shiftMinutes(s, 60));
      setAllDay(false);
      setLocation("");
      setType("rdv_client");
      setContactId(defaultContactId ?? "none");
      // Un nouvel événement ne doit pas hériter du projet du précédent ouvert.
      setProjectId("none");
      setResponsable(user?.id ?? AUCUN);
      duration.current = 60;
    }
  }, [open, event, defaultDay, defaultContactId, user?.id]);

  function moveStart(value: string) {
    setStart(value);
    if (value) setEnd(shiftMinutes(value, duration.current));
  }

  function applyDuration(minutes: number) {
    duration.current = minutes;
    setEnd(shiftMinutes(start, minutes));
  }

  /** Les valeurs envoyées en base, ou une erreur de saisie. */
  function buildValues() {
    if (!title.trim()) return { error: "Donnez un titre à l'événement." };
    // Le responsable n'a de sens que dans un espace d'équipe.
    const responsableValeur = estEquipe
      ? { assigned_to: responsable === AUCUN ? null : responsable }
      : {};
    if (allDay) {
      const jourDebut = jourDe(start);
      if (!jourDebut) return { error: "Indiquez la date de début." };
      const jourFin = jourDe(end) || jourDebut;
      // Un jour qu'on n'a pas touché garde son instant d'origine : recalculé
      // dans le fuseau de ce navigateur, corriger un titre décalait l'événement.
      const avant = event?.all_day ? joursAffiches(event) : null;
      const from = new Date(
        event && avant?.du === jourDebut ? event.starts_at : `${jourDebut}T00:00`,
      );
      const to = new Date(event && avant?.au === jourFin ? event.ends_at : `${jourFin}T23:59`);
      if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
        return { error: "Date invalide." };
      }
      if (to < from) return { error: "La date de fin précède la date de début." };
      return {
        values: {
          title: title.trim(),
          description: description || null,
          starts_at: from.toISOString(),
          ends_at: to.toISOString(),
          all_day: true,
          location: location || null,
          type: type as EventRow["type"],
          contact_id: contactId === "none" ? null : contactId,
          project_id: projectId === "none" ? null : projectId,
          ...responsableValeur,
        },
      };
    }
    const from = new Date(start);
    const to = new Date(end || start);
    if (Number.isNaN(from.getTime())) return { error: "Indiquez la date et l'heure de début." };
    if (Number.isNaN(to.getTime())) return { error: "Indiquez la date et l'heure de fin." };
    if (to <= from) return { error: "La fin doit être postérieure au début." };
    return {
      values: {
        title: title.trim(),
        description: description || null,
        starts_at: from.toISOString(),
        ends_at: to.toISOString(),
        all_day: false,
        location: location || null,
        type: type as EventRow["type"],
        contact_id: contactId === "none" ? null : contactId,
        project_id: projectId === "none" ? null : projectId,
        ...responsableValeur,
      },
    };
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const built = buildValues();
    if (built.error) return setError(built.error);
    try {
      if (event) {
        await update.mutateAsync({
          id: event.id,
          values: champsModifies(built.values!, event),
        });
        notifySuccess("Événement mis à jour");
      } else {
        await create.mutateAsync(built.values!);
        notifySuccess("Événement créé");
      }
      onOpenChange(false);
    } catch (err) {
      notifyError("Enregistrement impossible", { description: (err as Error).message });
    }
  }

  async function duplicate() {
    const built = buildValues();
    if (built.error) return setError(built.error);
    try {
      await create.mutateAsync({ ...built.values!, title: `${built.values!.title} (copie)` });
      notifySuccess("Événement dupliqué");
      onOpenChange(false);
    } catch (err) {
      notifyError("Duplication impossible", { description: (err as Error).message });
    }
  }

  async function handleDelete() {
    if (!event) return;
    try {
      await remove.mutateAsync(event.id);
      setConfirmDelete(false);
      onOpenChange(false);
      notifySuccess("Événement supprimé");
    } catch (err) {
      notifyError("Suppression impossible", { description: (err as Error).message });
    }
  }

  const busy = create.isPending || update.isPending || remove.isPending;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{event ? "Modifier l'événement" : "Nouvel événement"}</DialogTitle>
            <DialogDescription>
              Planifiez un rendez-vous ou un créneau de travail.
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
              <div className="space-y-2">
                <Label htmlFor="e-title">Titre</Label>
                <Input
                  id="e-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Point projet avec..."
                />
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-secondary/50 px-4 py-3">
                <Label htmlFor="e-allday" className="cursor-pointer">
                  Journée entière
                </Label>
                <Switch id="e-allday" checked={allDay} onCheckedChange={setAllDay} />
              </div>

              {allDay ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="e-start-date">Du</Label>
                    <Input
                      id="e-start-date"
                      type="date"
                      required
                      value={jourDe(start)}
                      onChange={(e) => {
                        setStart(e.target.value ? `${e.target.value}T00:00` : "");
                        setError(null);
                      }}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="e-end-date">Au</Label>
                    <Input
                      id="e-end-date"
                      type="date"
                      required
                      value={jourDe(end)}
                      onChange={(e) => {
                        setEnd(e.target.value ? `${e.target.value}T23:59` : "");
                        setError(null);
                      }}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="e-start">Début</Label>
                      <Input
                        id="e-start"
                        type="datetime-local"
                        required
                        value={start}
                        onChange={(e) => {
                          moveStart(e.target.value);
                          setError(null);
                        }}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="e-end">Fin</Label>
                      <Input
                        id="e-end"
                        type="datetime-local"
                        required
                        value={end}
                        onChange={(e) => {
                          setEnd(e.target.value);
                          // Fin effacée ou début vide : on garde la durée précédente.
                          const ecart = minutesBetween(start, e.target.value);
                          if (Number.isFinite(ecart)) duration.current = Math.max(15, ecart);
                          setError(null);
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {DURATIONS.map((d) => {
                      const active = minutesBetween(start, end) === d.minutes;
                      return (
                        <button
                          key={d.minutes}
                          type="button"
                          onClick={() => applyDuration(d.minutes)}
                          className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="e-type">Type</Label>
                  <Select value={type} onValueChange={setType}>
                    <SelectTrigger id="e-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {EVENT_TYPES.map((t) => (
                        <SelectItem key={t.value} value={t.value}>
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="e-projet">Projet</Label>
                  <Select value={projectId} onValueChange={setProjectId}>
                    <SelectTrigger id="e-projet">
                      <SelectValue placeholder="Aucun" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Aucun</SelectItem>
                      {projets
                        .filter((p) => p.status === "en_cours" || p.id === event?.project_id)
                        .map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
                <ChampResponsable
                  id="e-responsable"
                  value={responsable}
                  onChange={setResponsable}
                />
                <div className="space-y-2">
                  <Label htmlFor="e-contact">Contact lié</Label>
                  <Select value={contactId} onValueChange={setContactId}>
                    <SelectTrigger id="e-contact">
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
              </div>

              <div className="space-y-2">
                <Label htmlFor="e-location">Lieu</Label>
                <Input
                  id="e-location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Visio, bureau, adresse..."
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="e-desc">Description</Label>
                <Textarea
                  id="e-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <AvisEntretemps entretemps={busy ? null : entretemps} />
              <FormError>{error}</FormError>

              {event && <Historique fiche={event} />}
              <DialogFooter className={peutModifier ? "gap-2 sm:justify-between" : "hidden"}>
                <div className="flex gap-1">
                  {event ? (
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
                    {event ? "Enregistrer" : "Créer l'événement"}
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
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cet événement ?</AlertDialogTitle>
            <AlertDialogDescription>
              « {event?.title} » sera définitivement supprimé. Cette action est irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Supprimer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
