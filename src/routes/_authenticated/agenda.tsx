import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { fr } from "date-fns/locale";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Plus,
  Search,
  TriangleAlert,
} from "lucide-react";
import { EmptyInline } from "@/components/empty-state";
import { PastilleResponsable } from "@/components/equipe-ui";

import { PageHeader } from "@/components/app-shell";
import { EventDialog } from "@/components/event-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { occupeLeJour as occursOn, surPlusieursJours as spansDays } from "@/lib/agenda";
import { useContacts, useEvents, useProjects } from "@/lib/data";
import { useDroits } from "@/lib/espace";
import { projectColor } from "@/lib/projets";
import { chercheur } from "@/lib/recherche";
import { EVENT_TYPES, contactName, eventMeta, type Contact, type EventRow } from "@/lib/solo";

export const Route = createFileRoute("/_authenticated/agenda")({
  head: () => ({
    meta: [
      { title: "Agenda — OCRM" },
      {
        name: "description",
        content: "Planifiez vos rendez-vous clients, réunions et créneaux de travail.",
      },
      { property: "og:title", content: "Agenda — OCRM" },
      { property: "og:description", content: "Votre emploi du temps d'indépendant." },
    ],
  }),
  component: AgendaPage,
});

/* ── Aides de date ───────────────────────────────────────────────────────── */

const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes();
const hhmm = (iso: string) => format(parseISO(iso), "HH:mm");

/** Créneau visible d'un événement à l'intérieur d'un jour donné, en minutes. */
function slotWithinDay(e: EventRow, day: Date) {
  const s = parseISO(e.starts_at);
  const en = parseISO(e.ends_at);
  return {
    from: isSameDay(s, day) ? minutesOf(s) : 0,
    to: isSameDay(en, day) ? Math.max(minutesOf(en), minutesOf(s) + 15) : 24 * 60,
  };
}

/** Deux événements se chevauchent-ils dans le temps ? */
const overlaps = (a: EventRow, b: EventRow) =>
  parseISO(a.starts_at) < parseISO(b.ends_at) && parseISO(b.starts_at) < parseISO(a.ends_at);

/* ── Vue semaine : une vraie grille horaire ──────────────────────────────── */

const HOUR_H = 46;

type Placed = { e: EventRow; top: number; height: number; lane: number; lanes: number };

/**
 * Répartit les événements d'une journée en colonnes.
 * Les événements qui se chevauchent forment une grappe et se partagent
 * la largeur ; les autres occupent toute la colonne.
 */
function placeDay(list: EventRow[], day: Date, fromHour: number): Placed[] {
  const items = list
    .map((e) => ({ e, ...slotWithinDay(e, day) }))
    .sort((a, b) => a.from - b.from || b.to - a.to);

  const placed: Placed[] = [];
  let cluster: typeof items = [];
  let clusterEnd = -1;

  const flush = () => {
    if (!cluster.length) return;
    const laneEnds: number[] = [];
    const assigned = cluster.map((it) => {
      let lane = laneEnds.findIndex((end) => end <= it.from);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(it.to);
      } else {
        laneEnds[lane] = it.to;
      }
      return { it, lane };
    });
    for (const { it, lane } of assigned) {
      placed.push({
        e: it.e,
        top: ((it.from - fromHour * 60) / 60) * HOUR_H,
        height: Math.max(22, ((it.to - it.from) / 60) * HOUR_H - 2),
        lane,
        lanes: laneEnds.length,
      });
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const it of items) {
    if (cluster.length && it.from >= clusterEnd) flush();
    cluster.push(it);
    clusterEnd = Math.max(clusterEnd, it.to);
  }
  flush();
  return placed;
}

function WeekGrid({
  days,
  events,
  selected,
  onPick,
  onCreate,
  onSelectDay,
}: {
  days: Date[];
  events: EventRow[];
  selected: Date;
  onPick: (e: EventRow) => void;
  /** Absent pour un lecteur : les créneaux ne sont alors pas cliquables. */
  onCreate: ((at: Date) => void) | undefined;
  onSelectDay: (d: Date) => void;
}) {
  const timed = events.filter((e) => !e.all_day && !spansDays(e));
  // Seuls les bandeaux qui tombent dans la semaine affichée, sinon la ligne
  // « Journée » resterait visible et vide.
  const banners = events.filter(
    (e) => (e.all_day || spansDays(e)) && days.some((d) => occursOn(e, d)),
  );

  // La plage horaire s'ajuste au contenu, sans jamais descendre sous 8 h – 19 h.
  const { fromHour, toHour } = useMemo(() => {
    let min = 8;
    let max = 19;
    for (const d of days) {
      for (const e of timed.filter((x) => occursOn(x, d))) {
        const { from, to } = slotWithinDay(e, d);
        min = Math.min(min, Math.floor(from / 60));
        max = Math.max(max, Math.ceil(to / 60));
      }
    }
    return { fromHour: Math.max(0, min), toHour: Math.min(24, Math.max(max, min + 4)) };
  }, [days, timed]);

  const hours = Array.from({ length: toHour - fromHour }, (_, i) => fromHour + i);
  const bodyHeight = hours.length * HOUR_H;

  return (
    <div className="mt-1 overflow-x-auto">
      <div className="min-w-[42rem]">
        <div className="grid grid-cols-[3.5rem_repeat(7,1fr)] gap-px">
          <div />
          {days.map((d) => (
            <button
              key={d.toISOString()}
              onClick={() => onSelectDay(d)}
              className={`rounded-lg pb-2 pt-1 text-center transition-colors hover:bg-muted/50 ${
                isSameDay(d, selected) ? "bg-primary/10" : ""
              }`}
              aria-label={`Voir le ${format(d, "d MMMM", { locale: fr })}`}
            >
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">
                {format(d, "EEE", { locale: fr })}
              </p>
              <p
                className={`mx-auto mt-0.5 flex size-7 items-center justify-center rounded-full text-sm font-bold tabular-nums ${
                  isToday(d) ? "gradient-accent text-primary-foreground" : ""
                }`}
              >
                {format(d, "d")}
              </p>
            </button>
          ))}
        </div>

        {banners.length > 0 && (
          <div className="mb-1 grid grid-cols-[3.5rem_repeat(7,1fr)] gap-px">
            <div className="pr-2 pt-1 text-right text-[10px] font-semibold uppercase text-muted-foreground">
              Journée
            </div>
            {days.map((d) => (
              <div key={d.toISOString()} className="space-y-0.5 px-0.5">
                {banners
                  .filter((e) => occursOn(e, d))
                  .map((e) => (
                    <button
                      key={e.id}
                      onClick={() => onPick(e)}
                      className={`w-full truncate rounded-md px-1.5 py-1 text-left text-[11px] font-semibold ${eventMeta(e.type).class}`}
                    >
                      {e.title}
                    </button>
                  ))}
              </div>
            ))}
          </div>
        )}

        <div className="relative grid grid-cols-[3.5rem_repeat(7,1fr)] gap-px">
          <div>
            {hours.map((h) => (
              <div
                key={h}
                style={{ height: HOUR_H }}
                className="relative pr-2 text-right text-[10px] tabular-nums text-muted-foreground"
              >
                <span className="absolute -top-1.5 right-2">{String(h).padStart(2, "0")}:00</span>
              </div>
            ))}
          </div>

          {days.map((d) => {
            const placed = placeDay(
              timed.filter((e) => occursOn(e, d)),
              d,
              fromHour,
            );
            return (
              <div
                key={d.toISOString()}
                className={`relative ${isToday(d) ? "bg-primary/5" : ""}`}
                style={{ height: bodyHeight }}
              >
                {hours.map((h) =>
                  !onCreate ? (
                    <div key={h} className="border-t border-border/60" style={{ height: HOUR_H }} />
                  ) : (
                    <button
                      key={h}
                      onClick={() => {
                        const at = new Date(d);
                        at.setHours(h, 0, 0, 0);
                        onCreate(at);
                      }}
                      aria-label={`Créer un événement le ${format(d, "d MMMM", { locale: fr })} à ${h} h`}
                      className="block w-full border-t border-border/60 transition-colors hover:bg-muted/40"
                      style={{ height: HOUR_H }}
                    />
                  ),
                )}

                {placed.map(({ e, top, height, lane, lanes }) => {
                  const meta = eventMeta(e.type);
                  return (
                    <button
                      key={e.id}
                      onClick={() => onPick(e)}
                      style={{
                        top,
                        height,
                        left: `${(lane / lanes) * 100}%`,
                        width: `${(1 / lanes) * 100}%`,
                      }}
                      className={`absolute overflow-hidden rounded-md px-1.5 py-1 text-left ring-1 ring-background ${meta.class}`}
                    >
                      <span className="block truncate text-[11px] font-bold leading-tight">
                        {e.title}
                      </span>
                      {height > 34 && (
                        <span className="block truncate text-[10px] opacity-80">
                          {hhmm(e.starts_at)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ── Vue liste ───────────────────────────────────────────────────────────── */

function AgendaList({
  events,
  contacts,
  onPick,
}: {
  events: EventRow[];
  contacts: Contact[] | undefined;
  onPick: (e: EventRow) => void;
}) {
  if (events.length === 0) {
    return (
      <EmptyInline
        icon={CalendarDays}
        title="Aucun événement ne correspond"
        description="Changez de filtre ou de période pour retrouver vos rendez-vous."
      />
    );
  }

  const groups = new Map<string, EventRow[]>();
  for (const e of events) {
    const key = format(parseISO(e.starts_at), "yyyy-MM-dd");
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }

  return (
    <div className="mt-1 space-y-5">
      {[...groups.entries()].map(([key, list]) => (
        <div key={key}>
          <h3 className="stat-label mb-2">
            {format(parseISO(key), "EEEE d MMMM yyyy", { locale: fr })}
          </h3>
          <div className="space-y-2">
            {list.map((e) => {
              const meta = eventMeta(e.type);
              const linked = contacts?.find((c) => c.id === e.contact_id);
              return (
                <button
                  key={e.id}
                  onClick={() => onPick(e)}
                  className="row-item cursor-pointer items-start"
                >
                  <span className={`avatar-dot ${meta.class}`}>
                    <CalendarDays className="size-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2">
                      <span className="truncate font-semibold">{e.title}</span>
                      <PastilleResponsable userId={e.assigned_to} />
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3" />
                        {e.all_day
                          ? "Journée entière"
                          : `${hhmm(e.starts_at)} – ${hhmm(e.ends_at)}`}
                      </span>
                      {e.location ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3" />
                          {e.location}
                        </span>
                      ) : null}
                      {linked ? <span>{contactName(linked)}</span> : null}
                    </p>
                  </div>
                  <Badge className={`shrink-0 ${meta.class}`}>{meta.label}</Badge>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Page ────────────────────────────────────────────────────────────────── */

function AgendaPage() {
  const { peutModifier } = useDroits();
  const { data: events, isLoading } = useEvents();
  const { data: contacts } = useContacts();
  const { data: projets } = useProjects();

  const [cursor, setCursor] = useState(new Date());
  const [selected, setSelected] = useState(new Date());
  const [mode, setMode] = useState<"mois" | "semaine" | "liste">("mois");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<EventRow | null>(null);
  const [createAt, setCreateAt] = useState<Date | undefined>(undefined);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("tous");
  const [showPast, setShowPast] = useState(false);

  const filtered = useMemo(() => {
    const trouve = chercheur(query);
    return (events ?? []).filter((e) => {
      if (typeFilter !== "tous" && e.type !== typeFilter) return false;
      const linked = contacts?.find((c) => c.id === e.contact_id);
      return trouve([e.title, e.location, e.description, linked ? contactName(linked) : null]);
    });
  }, [events, contacts, query, typeFilter]);

  const days = useMemo(() => {
    if (mode === "semaine") {
      const start = startOfWeek(cursor, { weekStartsOn: 1 });
      return eachDayOfInterval({ start, end: addDays(start, 6) });
    }
    return eachDayOfInterval({
      start: startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 }),
      end: endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 }),
    });
  }, [cursor, mode]);

  const forDay = (d: Date) =>
    filtered
      .filter((e) => occursOn(e, d))
      .sort(
        (a, b) => Number(b.all_day) - Number(a.all_day) || a.starts_at.localeCompare(b.starts_at),
      );

  const dayEvents = forDay(selected);

  const listEvents = useMemo(() => {
    const now = Date.now();
    return filtered
      .filter((e) => showPast || parseISO(e.ends_at).getTime() >= now)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  }, [filtered, showPast]);

  // Chevauchements du jour sélectionné, pour l'avertissement.
  const clashes = useMemo(() => {
    const timed = dayEvents.filter((e) => !e.all_day);
    const set = new Set<string>();
    for (let i = 0; i < timed.length; i++) {
      for (let j = i + 1; j < timed.length; j++) {
        if (overlaps(timed[i]!, timed[j]!)) {
          set.add(timed[i]!.id);
          set.add(timed[j]!.id);
        }
      }
    }
    return set;
  }, [dayEvents]);

  const shift = (dir: number) =>
    setCursor(
      mode === "semaine"
        ? addDays(cursor, dir * 7)
        : dir > 0
          ? addMonths(cursor, 1)
          : subMonths(cursor, 1),
    );

  function openNew(at?: Date) {
    setEditing(null);
    // Un jour seul (minuit) : le dialogue propose alors une heure utile, et non
    // l'heure à laquelle la page a été ouverte.
    setCreateAt(at ?? startOfDay(selected));
    setOpen(true);
  }

  function openEdit(e: EventRow) {
    setSelected(parseISO(e.starts_at));
    setEditing(e);
    setOpen(true);
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Agenda"
        description="Vos rendez-vous et créneaux de travail."
        action={
          peutModifier ? (
            <Button onClick={() => openNew()}>
              <Plus className="size-4" /> Nouvel événement
            </Button>
          ) : null
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un titre, un lieu, un contact..."
            className="pl-9"
          />
        </div>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-52" aria-label="Filtrer par type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="tous">Tous les types</SelectItem>
            {EVENT_TYPES.map((t) => (
              <SelectItem key={t.value} value={t.value}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="card-soft p-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <div className="flex w-full min-w-0 items-center gap-1 sm:w-auto">
              {/* La liste montre tout : y changer de mois ne ferait rien. */}
              {mode !== "liste" && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => shift(-1)}
                  aria-label="Précédent"
                >
                  <ChevronLeft className="size-4" />
                </Button>
              )}
              <span className="min-w-0 flex-1 truncate text-center text-sm font-semibold first-letter:uppercase sm:min-w-40 sm:flex-none sm:text-base">
                {mode === "liste"
                  ? `${listEvents.length} événement${listEvents.length > 1 ? "s" : ""}`
                  : mode === "mois"
                    ? format(cursor, "MMMM yyyy", { locale: fr })
                    : `${format(days[0]!, "d MMM", { locale: fr })} – ${format(days[6]!, "d MMM", { locale: fr })}`}
              </span>
              {mode !== "liste" && (
                <Button variant="ghost" size="icon" onClick={() => shift(1)} aria-label="Suivant">
                  <ChevronRight className="size-4" />
                </Button>
              )}
            </div>
            <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
              <Button
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => {
                  setCursor(new Date());
                  setSelected(new Date());
                }}
              >
                Aujourd'hui
              </Button>
              <div className="flex min-w-0 flex-1 rounded-full bg-secondary/60 p-1 sm:flex-none">
                {(["mois", "semaine", "liste"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMode(m)}
                    className={`flex-1 cursor-pointer rounded-full px-3 py-1.5 text-sm font-semibold first-letter:uppercase transition-all sm:flex-none sm:px-4 ${
                      mode === m
                        ? "gradient-accent text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {isLoading ? (
            <Skeleton className="mt-1 h-96 w-full rounded-3xl" />
          ) : mode === "liste" ? (
            <>
              <label className="mb-3 flex items-center justify-end gap-2 text-xs text-muted-foreground">
                Afficher les événements passés
                <Switch checked={showPast} onCheckedChange={setShowPast} />
              </label>
              <AgendaList events={listEvents} contacts={contacts} onPick={openEdit} />
            </>
          ) : mode === "semaine" ? (
            <WeekGrid
              days={days}
              events={filtered}
              selected={selected}
              onPick={openEdit}
              onCreate={peutModifier ? openNew : undefined}
              onSelectDay={setSelected}
            />
          ) : (
            <>
              <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
                {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
              </div>
              <div className="mt-1 grid grid-cols-7 gap-1">
                {days.map((d) => {
                  const list = forDay(d);
                  const isSel = isSameDay(d, selected);
                  return (
                    <button
                      key={d.toISOString()}
                      onClick={() => setSelected(d)}
                      onDoubleClick={() => {
                        setSelected(d);
                        if (peutModifier) openNew(d);
                      }}
                      className={`min-h-20 cursor-pointer rounded-2xl p-1.5 text-left align-top transition-colors sm:min-h-28 ${
                        isSel ? "bg-primary/15" : "hover:bg-muted/60"
                      } ${!isSameMonth(d, cursor) ? "opacity-40" : ""}`}
                    >
                      <span
                        className={`inline-flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                          isToday(d) ? "gradient-accent text-primary-foreground" : ""
                        }`}
                      >
                        {format(d, "d")}
                      </span>

                      {/* Pastilles en petit écran, titres dès que la place le permet. */}
                      <div className="mt-1 flex flex-wrap gap-0.5 sm:hidden">
                        {list.slice(0, 4).map((e) => (
                          <span
                            key={e.id}
                            className={`size-1.5 rounded-full ${eventMeta(e.type).dot}`}
                          />
                        ))}
                      </div>
                      <div className="mt-1 hidden space-y-0.5 sm:block">
                        {list.slice(0, 3).map((e) => (
                          <span
                            key={e.id}
                            className={`block truncate rounded px-1 py-0.5 text-[10px] font-semibold ${eventMeta(e.type).class}`}
                          >
                            {e.all_day ? "" : `${hhmm(e.starts_at)} `}
                            {e.title}
                          </span>
                        ))}
                        {list.length > 3 && (
                          <span className="block px-1 text-[10px] font-semibold text-muted-foreground">
                            +{list.length - 3}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <aside className="card-soft p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-semibold first-letter:uppercase">
                {format(selected, "EEEE d MMMM", { locale: fr })}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {dayEvents.length} événement{dayEvents.length > 1 ? "s" : ""}
              </p>
            </div>
            {peutModifier && (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Ajouter un événement ce jour"
                onClick={() => openNew(selected)}
              >
                <Plus className="size-4" />
              </Button>
            )}
          </div>

          {clashes.size > 0 && (
            <p className="mt-3 inline-flex items-start gap-1.5 rounded-xl bg-warning/15 px-3 py-2 text-xs font-medium text-warning">
              <TriangleAlert className="mt-px size-3.5 shrink-0" />
              Deux rendez-vous se chevauchent ce jour-là.
            </p>
          )}

          {dayEvents.length === 0 ? (
            <div className="mt-6 text-center">
              <CalendarDays className="mx-auto size-8 text-muted-foreground/60" />
              <p className="mt-2 text-sm text-muted-foreground">Journée libre.</p>
              {peutModifier && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => openNew(selected)}
                >
                  Ajouter
                </Button>
              )}
            </div>
          ) : (
            <ul className="mt-4 space-y-2">
              {dayEvents.map((e) => {
                const meta = eventMeta(e.type);
                const linked = contacts?.find((c) => c.id === e.contact_id);
                // La couleur de type reste : elle dit la nature du rendez-vous.
                // Le projet s'ajoute en liseré, sans lui disputer la place.
                const projet = e.project_id
                  ? projets?.find((p) => p.id === e.project_id)
                  : undefined;
                const teinte = projet ? projectColor(projet.color) : null;
                return (
                  <li key={e.id}>
                    <button
                      onClick={() => openEdit(e)}
                      className={`w-full rounded-2xl p-4 text-left transition-transform active:scale-[0.99] ${meta.soft} ${
                        clashes.has(e.id) ? "ring-1 ring-warning/50" : ""
                      } ${teinte ? `border-l-4 ${teinte.bord}` : ""}`}
                    >
                      <p className="flex items-center gap-2">
                        <span className="truncate font-semibold">{e.title}</span>
                        <PastilleResponsable userId={e.assigned_to} />
                      </p>
                      <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="size-3" />
                        {e.all_day
                          ? "Journée entière"
                          : `${hhmm(e.starts_at)} – ${hhmm(e.ends_at)}`}
                        {spansDays(e) && !e.all_day
                          ? ` · jusqu'au ${format(parseISO(e.ends_at), "d MMM", { locale: fr })}`
                          : ""}
                      </p>
                      {e.location ? (
                        <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <MapPin className="size-3" />
                          {e.location}
                        </p>
                      ) : null}
                      <div className="mt-2 flex flex-wrap gap-1">
                        <Badge className={meta.class}>{meta.label}</Badge>
                        {projet && teinte ? (
                          <Badge variant="secondary" className="inline-flex items-center gap-1.5">
                            <span className={`size-2 rounded-full ${teinte.dot}`} />
                            {projet.name}
                          </Badge>
                        ) : null}
                        {linked ? <Badge variant="secondary">{contactName(linked)}</Badge> : null}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>

      <EventDialog
        open={open}
        onOpenChange={setOpen}
        event={editing}
        defaultDay={editing ? undefined : createAt}
      />
    </div>
  );
}
