import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import {
  addDays,
  endOfWeek,
  format,
  formatDistanceToNowStrict,
  isPast,
  isSameDay,
  isToday,
  parseISO,
  startOfDay,
  subMonths,
} from "date-fns";
import { fr } from "date-fns/locale";
import {
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  CheckSquare,
  ChevronRight,
  Clock,
  FolderKanban,
  ListTodo,
  MapPin,
  Sparkles,
  TriangleAlert,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";

import { Demarrage } from "@/components/onboarding";
import { EmptyInline, EmptyState } from "@/components/empty-state";
import { EventDialog } from "@/components/event-dialog";
import { TaskDialog } from "@/components/task-dialog";
import { ContactDialog } from "@/components/contact-dialog";
import { TransactionDialog } from "@/components/transaction-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  tasksApi,
  useContacts,
  useEvents,
  useProfile,
  useProjects,
  useTasks,
  useTransactions,
} from "@/lib/data";
import { occupeLeJour, surPlusieursJours } from "@/lib/agenda";
import {
  aujourdhui,
  avancement,
  centimes,
  enEuros,
  projectColor,
  tachesDe,
  type Project,
} from "@/lib/projets";
import {
  categoryMeta,
  contactName,
  eventMeta,
  formatMoney,
  initials,
  priorityMeta,
  txCategoryLabel,
  type Contact,
  type EventRow,
  type Task,
  type Transaction,
} from "@/lib/solo";
import { notifyError, notifySuccess } from "@/lib/notify";
import { useDroits } from "@/lib/espace";
import { useAuth } from "@/hooks/useAuth";
import { useMinute } from "@/hooks/useMaintenant";

export const Route = createFileRoute("/_authenticated/tableau-de-bord")({
  head: () => ({
    meta: [
      { title: "Tableau de bord — OCRM" },
      {
        name: "description",
        content: "Vue d'ensemble de votre journée : rendez-vous, tâches prioritaires et contacts.",
      },
      { property: "og:title", content: "Tableau de bord — OCRM" },
      { property: "og:description", content: "Votre journée d'indépendant en un coup d'œil." },
    ],
  }),
  component: Dashboard,
});

const isLate = (t: Task) =>
  t.status !== "terminee" &&
  !!t.due_date &&
  isPast(startOfDay(parseISO(t.due_date))) &&
  !isToday(parseISO(t.due_date));

const greeting = (d: Date) => (d.getHours() < 18 ? "Bonjour" : "Bonsoir");

/* ── Carte d'ouverture : le prochain rendez-vous ─────────────────────────── */

function NextEventCard({
  next,
  todayCount,
  firstName,
  contact,
  onCreate,
}: {
  next: EventRow | null;
  todayCount: number;
  firstName: string;
  contact: Contact | undefined;
  /** Absent pour un lecteur : la carte n'invite alors pas à planifier. */
  onCreate: (() => void) | undefined;
}) {
  const today = new Date();
  const start = next ? parseISO(next.starts_at) : null;
  const end = next ? parseISO(next.ends_at) : null;
  const running = start && end && start <= today && end >= today;

  return (
    <section className="gradient-accent glow-accent relative overflow-hidden rounded-[28px] p-5 text-primary-foreground sm:p-7 md:p-9">
      <div
        aria-hidden
        className="absolute -right-16 -top-24 size-64 rounded-full bg-white/10 blur-2xl"
      />

      <div className="relative flex flex-wrap items-start justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold opacity-90">
            {greeting(today)} {firstName} 👋
          </p>
          <p className="mt-0.5 text-sm first-letter:uppercase opacity-70">
            {format(today, "EEEE d MMMM", { locale: fr })}
          </p>
        </div>
        <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold">
          {todayCount === 0 ? "Journée libre" : `${todayCount} rendez-vous aujourd'hui`}
        </span>
      </div>

      {next && start ? (
        <div className="relative mt-6 sm:mt-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] opacity-75">
            {running ? "En cours" : "Prochain rendez-vous"}
          </p>
          <p className="mt-2 font-display text-2xl font-bold leading-tight tracking-[-0.035em] [overflow-wrap:anywhere] sm:text-3xl md:text-4xl">
            {next.title}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs opacity-90 sm:gap-x-5 sm:text-sm">
            <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
              <Clock className="size-4" />
              {next.all_day
                ? "Journée entière"
                : surPlusieursJours(next)
                  ? `jusqu'au ${format(parseISO(next.ends_at), "d MMM 'à' HH:mm", { locale: fr })}`
                  : `${format(start, "HH:mm")} – ${format(parseISO(next.ends_at), "HH:mm")}`}
            </span>
            {!running && (
              <span className="opacity-80">
                {formatDistanceToNowStrict(start, { locale: fr, addSuffix: true })}
              </span>
            )}
            {!isToday(start) && (
              <span className="first-letter:uppercase opacity-80">
                {format(start, "EEEE d MMM", { locale: fr })}
              </span>
            )}
            {next.location && (
              <span className="inline-flex items-center gap-1.5 opacity-80">
                <MapPin className="size-4" />
                {next.location}
              </span>
            )}
            {contact && <span className="opacity-80">{contactName(contact)}</span>}
          </div>
        </div>
      ) : (
        <div className="relative mt-6 sm:mt-8">
          <p className="font-display text-xl font-bold tracking-[-0.03em] sm:text-2xl md:text-3xl">
            Aucun rendez-vous à venir
          </p>
          <p className="mt-2 max-w-md text-sm opacity-80">
            Votre agenda est vide. C'est le moment d'avancer sur vos projets de fond — ou de
            planifier la suite.
          </p>
          {onCreate && (
            <button
              onClick={onCreate}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/15 px-5 py-2.5 text-sm font-semibold transition-colors hover:bg-white/25"
            >
              Planifier un rendez-vous
              <ArrowRight className="size-4" />
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/* ── Bandeau de mesures ──────────────────────────────────────────────────── */

function MetricTile({
  label,
  value,
  hint,
  icon: Icon,
  to,
  alert = false,
}: {
  label: string;
  /** Déjà mis en forme par l'appelant : un compte ou un montant. */
  value: string;
  hint: string;
  icon: typeof Users;
  to: string;
  alert?: boolean;
}) {
  return (
    <Link
      to={to}
      className={`card-soft group flex flex-col gap-3 p-4 transition-transform active:scale-[0.99] md:p-5 ${
        alert ? "ring-1 ring-destructive/40" : ""
      }`}
    >
      <div className="flex items-center justify-between">
        <span
          className={`flex size-9 items-center justify-center rounded-full ${
            alert ? "bg-destructive/15 text-destructive" : "bg-muted text-muted-foreground"
          }`}
        >
          <Icon className="size-[17px]" />
        </span>
        <ChevronRight className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
      <div>
        <p
          className={`font-display text-2xl font-bold leading-none tracking-[-0.04em] tabular-nums md:text-3xl ${
            alert ? "text-destructive" : ""
          }`}
        >
          {value}
        </p>
        <p className="stat-label mt-2">{label}</p>
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      </div>
    </Link>
  );
}

/* ── La journée, sur un rail horaire ─────────────────────────────────────── */

function DayTimeline({
  events,
  contacts,
}: {
  events: EventRow[];
  contacts: Contact[] | undefined;
}) {
  const now = new Date();
  const upcomingIndex = events.findIndex((e) => parseISO(e.starts_at) > now);
  const nowPosition = upcomingIndex === -1 ? events.length : upcomingIndex;

  if (events.length === 0) {
    return (
      <EmptyInline
        icon={CalendarDays}
        title="Aucun rendez-vous aujourd'hui"
        description="Profitez-en pour avancer sur vos projets de fond."
      />
    );
  }

  const nowMarker = (
    <li key="maintenant" className="flex items-center gap-3 py-1" aria-label="Heure actuelle">
      <span className="w-12 shrink-0 text-right text-[11px] font-bold tabular-nums text-primary">
        {format(now, "HH:mm")}
      </span>
      <span className="size-2 shrink-0 rounded-full bg-primary" />
      <span className="h-px flex-1 bg-primary/40" />
      <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-primary">
        maintenant
      </span>
    </li>
  );

  // Une liste plate de <li> : le repère « maintenant » est un frère des
  // rendez-vous, jamais un enfant — imbriquer des <li> casse l'hydratation.
  const rows: ReactNode[] = [];
  events.forEach((e, i) => {
    if (i === nowPosition) rows.push(nowMarker);
    const meta = eventMeta(e.type);
    const start = parseISO(e.starts_at);
    const linked = contacts?.find((c) => c.id === e.contact_id);
    const past = parseISO(e.ends_at) < now;
    rows.push(
      <li key={e.id} className={`flex gap-3 ${past ? "opacity-55" : ""}`}>
        <span className="w-12 shrink-0 pt-2.5 text-right text-xs font-semibold tabular-nums text-muted-foreground">
          {e.all_day || !isToday(start) ? "—" : format(start, "HH:mm")}
        </span>
        <span className="relative flex w-2 shrink-0 justify-center">
          <span className={`mt-3 size-2 shrink-0 rounded-full ${meta.dot}`} />
          {i < events.length - 1 && (
            <span className="absolute bottom-0 left-1/2 top-6 w-px -translate-x-1/2 bg-muted-foreground/25" />
          )}
        </span>
        <div className="min-w-0 flex-1 rounded-xl px-3 py-2 transition-colors hover:bg-muted/50">
          <p className="truncate font-semibold">{e.title}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {meta.label}
            {e.location ? ` · ${e.location}` : ""}
            {linked ? ` · ${contactName(linked)}` : ""}
          </p>
        </div>
      </li>,
    );
  });
  if (nowPosition === events.length) rows.push(nowMarker);

  return <ul className="space-y-0.5">{rows}</ul>;
}

/* ── Les sept prochains jours ────────────────────────────────────────────── */

type DayLoad = { date: Date; rdv: number; taches: number };

function WeekChart({ days }: { days: DayLoad[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => d.rdv + d.taches));
  const TRACK = 88; // hauteur du gabarit, en pixels

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-graph-rdv" />
          Rendez-vous
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-graph-tache" />
          Tâches
        </span>
      </div>

      <div className="relative flex items-end justify-between gap-1.5">
        {days.map((d, i) => {
          const total = d.rdv + d.taches;
          const today = isToday(d.date);
          const segments = [
            { key: "taches", value: d.taches, cls: "bg-graph-tache" },
            { key: "rdv", value: d.rdv, cls: "bg-graph-rdv" },
          ].filter((s) => s.value > 0);

          return (
            <div
              key={d.date.toISOString()}
              className="flex min-w-0 flex-1 flex-col items-center gap-2"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              <span
                className={`text-[11px] font-bold tabular-nums ${
                  total > 0 ? "text-foreground" : "text-transparent"
                }`}
              >
                {total || 0}
              </span>

              <div className="flex w-full flex-col justify-end gap-[2px]" style={{ height: TRACK }}>
                {segments.length === 0 ? (
                  <span className="h-[3px] w-full rounded-full bg-muted" />
                ) : (
                  segments.map((s, si) => (
                    <span
                      key={s.key}
                      className={`w-full ${s.cls} ${si === 0 ? "rounded-t-[4px]" : ""}`}
                      style={{ height: Math.max(4, (s.value / max) * (TRACK - 6)) }}
                    />
                  ))
                )}
              </div>

              <div className="text-center">
                <p
                  className={`text-[11px] font-semibold uppercase ${
                    today ? "text-primary" : "text-muted-foreground"
                  }`}
                >
                  {format(d.date, "EEEEE", { locale: fr })}
                </p>
                <p
                  className={`text-[11px] tabular-nums ${
                    today ? "font-bold text-primary" : "text-muted-foreground"
                  }`}
                >
                  {format(d.date, "d")}
                </p>
              </div>
            </div>
          );
        })}

        {hover !== null && days[hover] && (
          <div
            className="pointer-events-none absolute -top-2 left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-popover px-3 py-2 text-xs shadow-lg"
            role="status"
          >
            <p className="font-semibold first-letter:uppercase">
              {format(days[hover].date, "EEEE d MMMM", { locale: fr })}
            </p>
            <p className="mt-0.5 text-muted-foreground">
              {days[hover].rdv} rendez-vous · {days[hover].taches} tâches
            </p>
          </div>
        )}
      </div>

      {/* Équivalent tabulaire, pour les lecteurs d'écran et l'impression. */}
      <div className="sr-only">
        <table>
          <caption>Charge des sept prochains jours</caption>
          <thead>
            <tr>
              <th scope="col">Jour</th>
              <th scope="col">Rendez-vous</th>
              <th scope="col">Tâches</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date.toISOString()}>
                <th scope="row">{format(d.date, "EEEE d MMMM", { locale: fr })}</th>
                <td>{d.rdv}</td>
                <td>{d.taches}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ── Trésorerie ──────────────────────────────────────────────────────────── */

type MonthNet = { key: string; date: Date; net: number; recu: number; paye: number };

/**
 * Solde net des six derniers mois, en barres divergentes autour d'un zéro.
 * Le signe est porté par la position (au-dessus ou en dessous de la ligne),
 * pas seulement par la couleur : la paire bleu/ocre passe les contrôles
 * daltonisme là où le vert/rouge attendu échoue.
 */
function CashTrend({ months }: { months: MonthNet[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...months.map((m) => Math.abs(m.net)));
  const HALF = 30;

  return (
    <div className="mt-5">
      <div className="relative flex items-stretch justify-between gap-1.5">
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border" />
        {months.map((m, i) => {
          const current = i === months.length - 1;
          const h = Math.max(3, (Math.abs(m.net) / max) * HALF);
          return (
            <div
              key={m.key}
              className="flex min-w-0 flex-1 flex-col items-center"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              <div className="flex w-full flex-col" style={{ height: HALF * 2 }}>
                <div className="flex flex-1 items-end">
                  {m.net > 0 && (
                    <span
                      className="w-full rounded-t-[3px] bg-graph-positif"
                      style={{ height: h }}
                    />
                  )}
                </div>
                <div className="flex flex-1 items-start">
                  {m.net < 0 && (
                    <span
                      className="w-full rounded-b-[3px] bg-graph-negatif"
                      style={{ height: h }}
                    />
                  )}
                </div>
              </div>
              <p
                className={`mt-2 text-[10px] font-semibold uppercase ${
                  current ? "text-primary" : "text-muted-foreground"
                }`}
              >
                {format(m.date, "MMM", { locale: fr })}
              </p>
            </div>
          );
        })}

        {hover !== null && months[hover] && (
          <div
            className="pointer-events-none absolute -top-3 left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-popover px-3 py-2 text-xs shadow-lg"
            role="status"
          >
            <p className="font-semibold first-letter:uppercase">
              {format(months[hover].date, "MMMM yyyy", { locale: fr })}
            </p>
            <p className="mt-0.5 text-muted-foreground">
              {formatMoney(months[hover].recu)} reçus · {formatMoney(months[hover].paye)} payés
            </p>
          </div>
        )}
      </div>

      <div className="sr-only">
        <table>
          <caption>Solde net des six derniers mois</caption>
          <thead>
            <tr>
              <th scope="col">Mois</th>
              <th scope="col">Reçu</th>
              <th scope="col">Payé</th>
              <th scope="col">Net</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.key}>
                <th scope="row">{format(m.date, "MMMM yyyy", { locale: fr })}</th>
                <td>{formatMoney(m.recu)}</td>
                <td>{formatMoney(m.paye)}</td>
                <td>{formatMoney(m.net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ── Actions rapides ─────────────────────────────────────────────────────── */

function QuickAction({
  label,
  icon: Icon,
  onClick,
  to,
}: {
  label: string;
  icon: typeof Users;
  onClick?: () => void;
  to?: string;
}) {
  const inner = (
    <>
      <span className="flex size-14 items-center justify-center rounded-full bg-card text-primary transition-all duration-200 group-hover:bg-primary/15 group-active:scale-95">
        <Icon className="size-5" />
      </span>
      <span className="text-[11px] font-semibold text-muted-foreground">{label}</span>
    </>
  );
  const cls =
    "group flex w-[4.5rem] shrink-0 snap-start cursor-pointer flex-col items-center gap-2 text-center sm:w-20";
  return to ? (
    <Link to={to} className={cls}>
      {inner}
    </Link>
  ) : (
    <button onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}

/* ── En-tête de panneau ──────────────────────────────────────────────────── */

function PanelHead({ title, to, cta }: { title: string; to: string; cta: string }) {
  return (
    <div className="mb-4 flex items-center justify-between">
      <h2 className="stat-label">{title}</h2>
      <Link
        to={to}
        className="inline-flex items-center gap-0.5 text-xs font-semibold text-primary hover:underline"
      >
        {cta}
        <ChevronRight className="size-3.5" />
      </Link>
    </div>
  );
}

/* ── Page ────────────────────────────────────────────────────────────────── */

function Dashboard() {
  const { data: profile } = useProfile();
  const { data: events, isLoading: le } = useEvents();
  const { data: tasks, isLoading: lt } = useTasks();
  const { data: contacts, isLoading: lc } = useContacts();
  const { data: transactions, isLoading: ltx } = useTransactions();
  const { data: projets } = useProjects();
  const updateTask = tasksApi.useUpdate();
  const { voitFinances, peutModifier, estEquipe } = useDroits();
  const { user } = useAuth();
  // Dans une équipe, le tableau de bord s'ouvre sur ce qui me concerne.
  const [portee, setPortee] = useState<"moi" | "equipe">("moi");
  const pourMoi = estEquipe && portee === "moi";

  const [eventOpen, setEventOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [txOpen, setTxOpen] = useState(false);

  const chargement = le || lt || lc || ltx;
  // Une fois affichée, la page le reste : si une liste se recharge plus tard
  // (rôle changé, par exemple), revenir au squelette fermerait un dialogue ouvert.
  const [dejaAffiche, setDejaAffiche] = useState(false);
  if (!chargement && !dejaAffiche) setDejaAffiche(true);
  const loading = chargement && !dejaAffiche;
  const minute = useMinute();

  const model = useMemo(() => {
    const now = new Date();
    const today = startOfDay(now);
    const weekEnd = endOfWeek(now, { weekStartsOn: 1 });
    // Un rendez-vous annulé n'occupe plus la journée : ni « prochain
    // rendez-vous », ni charge des sept jours.
    // « Moi » : mes tâches, et les rendez-vous qui me sont attribués ou qui ne
    // le sont à personne (une réunion d'équipe concerne tout le monde).
    const allEvents = (events ?? []).filter(
      (e) => e.status !== "annule" && (!pourMoi || !e.assigned_to || e.assigned_to === user?.id),
    );
    const allTasks = (tasks ?? []).filter((t) => !pourMoi || t.assigned_to === user?.id);
    const allTx = transactions ?? [];

    // occurred_on est une date « AAAA-MM-JJ » : le préfixe suffit à grouper par mois,
    // sans conversion de fuseau qui décalerait le 1er du mois.
    const monthKey = (d: Date) => format(d, "yyyy-MM");
    const amountOf = (t: Transaction) => Number(t.amount) || 0;

    const months: MonthNet[] = Array.from({ length: 6 }, (_, i) => {
      const date = subMonths(now, 5 - i);
      const key = monthKey(date);
      const rows = enEuros(allTx).filter((t) => t.occurred_on?.startsWith(key));
      const recu = rows.filter((t) => t.direction === "recu").reduce((s, t) => s + amountOf(t), 0);
      const paye = rows.filter((t) => t.direction === "paye").reduce((s, t) => s + amountOf(t), 0);
      return {
        key,
        date,
        recu: centimes(recu),
        paye: centimes(paye),
        net: centimes(recu - paye),
      };
    });

    const thisMonth = months[months.length - 1]!;
    const recentTx = [...allTx]
      .sort((a, b) => (b.occurred_on ?? "").localeCompare(a.occurred_on ?? ""))
      .slice(0, 5);

    const todayEvents = allEvents
      // Commencé hier et toujours en cours : il occupe bien la journée.
      .filter((e) => occupeLeJour(e, now))
      .sort(
        (a, b) => Number(b.all_day) - Number(a.all_day) || a.starts_at.localeCompare(b.starts_at),
      );

    // Un salon de trois jours ne doit pas cacher le rendez-vous de 14 h : un
    // événement de fond déjà commencé ne passe devant que s'il n'y a rien
    // d'autre aujourd'hui.
    const aVenir = allEvents.filter((e) => parseISO(e.ends_at) >= now);
    const deFond = (e: EventRow) =>
      (e.all_day || surPlusieursJours(e)) && parseISO(e.starts_at) <= now;
    const next = aVenir.find((e) => !deFond(e) && occupeLeJour(e, now)) ?? aVenir[0] ?? null;

    const openTasks = allTasks.filter((t) => t.status !== "terminee");
    const overdue = openTasks.filter(isLate);
    const dueToday = openTasks.filter((t) => t.due_date && isToday(parseISO(t.due_date)));
    const thisWeek = openTasks.filter(
      (t) => t.due_date && parseISO(t.due_date) <= weekEnd && parseISO(t.due_date) >= today,
    );

    const priorityTasks = [...openTasks]
      .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"))
      .slice(0, 5);

    const week: DayLoad[] = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i);
      return {
        date,
        rdv: allEvents.filter((e) => occupeLeJour(e, date)).length,
        taches: openTasks.filter((t) => t.due_date && isSameDay(parseISO(t.due_date), date)).length,
      };
    });

    return {
      todayEvents,
      next,
      overdue,
      dueToday,
      thisWeek,
      priorityTasks,
      week,
      months,
      thisMonth,
      recentTx,
    };
    // `minute` : « aujourd'hui », « en retard » et « prochain rendez-vous »
    // avancent avec l'heure, même quand aucune donnée ne change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, tasks, transactions, pourMoi, user?.id, minute]);

  const nextContact = contacts?.find((c) => c.id === model.next?.contact_id);
  const recentContacts = (contacts ?? []).slice(0, 5);

  const isEmpty =
    !loading &&
    (events ?? []).length === 0 &&
    (tasks ?? []).length === 0 &&
    (contacts ?? []).length === 0 &&
    (transactions ?? []).length === 0;

  async function toggleTask(id: string, done: boolean) {
    try {
      await updateTask.mutateAsync({
        id,
        values: {
          status: done ? "terminee" : "a_faire",
          completed_at: done ? new Date().toISOString() : null,
        },
      });
      notifySuccess(done ? "Tâche terminée 🎉" : "Tâche réouverte");
    } catch (err) {
      notifyError("Mise à jour impossible", { description: (err as Error).message });
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <Skeleton className="h-56 rounded-[28px]" />
        <Skeleton className="h-24 rounded-3xl" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-36 rounded-3xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Skeleton className="h-80 rounded-3xl lg:col-span-7" />
          <Skeleton className="h-80 rounded-3xl lg:col-span-5" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl">
      {estEquipe && (
        <div
          className="mb-3 inline-flex rounded-full border border-border p-0.5"
          role="group"
          aria-label="Portée du tableau de bord"
        >
          {(
            [
              { value: "moi", label: "Ce qui me concerne" },
              { value: "equipe", label: "Toute l'équipe" },
            ] as const
          ).map((v) => (
            <button
              key={v.value}
              onClick={() => setPortee(v.value)}
              aria-pressed={portee === v.value}
              className={`rounded-full px-3.5 py-1.5 text-sm transition-colors ${
                portee === v.value
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted"
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      )}
      <NextEventCard
        next={model.next}
        todayCount={model.todayEvents.length}
        firstName={profile?.first_name || ""}
        contact={nextContact}
        onCreate={peutModifier ? () => setEventOpen(true) : undefined}
      />

      <div className="-mx-4 mt-6 flex snap-x snap-mandatory gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:gap-6 sm:px-0">
        {peutModifier && (
          <>
            <QuickAction
              label="Nouveau RDV"
              icon={CalendarPlus}
              onClick={() => setEventOpen(true)}
            />
            <QuickAction
              label="Nouveau contact"
              icon={UserPlus}
              onClick={() => setContactOpen(true)}
            />
            <QuickAction label="Nouvelle tâche" icon={ListTodo} onClick={() => setTaskOpen(true)} />
          </>
        )}
        {voitFinances && (
          <QuickAction label="Opération" icon={Wallet} onClick={() => setTxOpen(true)} />
        )}
        <QuickAction label="Agenda" icon={CalendarDays} to="/agenda" />
      </div>

      {/* Le guide de démarrage passe avant tout le reste tant qu'il a lieu
          d'être ; il se retire seul une fois les quatre gestes faits. */}
      {peutModifier && <Demarrage profile={profile} />}

      {isEmpty ? (
        <div className="mt-8">
          <EmptyState
            icon={Sparkles}
            title="Bienvenue sur OCRM"
            description={
              peutModifier
                ? "Votre espace est encore vide. Commencez par ajouter un contact, planifier un rendez-vous ou noter une tâche."
                : "Cet espace est encore vide."
            }
          >
            {peutModifier && (
              <>
                <Button onClick={() => setContactOpen(true)}>Ajouter un contact</Button>
                <Button variant="outline" onClick={() => setEventOpen(true)}>
                  Planifier un rendez-vous
                </Button>
              </>
            )}
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="mt-8 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
            <MetricTile
              label="En retard"
              value={String(model.overdue.length)}
              hint={model.overdue.length === 0 ? "Rien ne traîne" : "À traiter en priorité"}
              icon={TriangleAlert}
              to="/taches"
              alert={model.overdue.length > 0}
            />
            <MetricTile
              label="Aujourd'hui"
              value={String(model.dueToday.length)}
              hint="Tâches à rendre"
              icon={CheckSquare}
              to="/taches"
            />
            {voitFinances ? (
              <MetricTile
                label="Encaissé ce mois"
                value={formatMoney(model.thisMonth.recu)}
                hint="Sommes reçues"
                icon={Wallet}
                to="/finances"
              />
            ) : (
              <MetricTile
                label="Projets en cours"
                value={String((projets ?? []).filter((p) => p.status === "en_cours").length)}
                hint="Dans cet espace"
                icon={FolderKanban}
                to="/projets"
              />
            )}
            <MetricTile
              label="Contacts"
              value={String((contacts ?? []).length)}
              hint="Dans votre répertoire"
              icon={Users}
              to="/contacts"
            />
          </div>

          <ProjetsEnRetard projets={projets} taches={tasks} />

          <div className="mt-4 grid gap-4 lg:grid-cols-12">
            <section
              className={`card-soft p-5 md:p-6 ${voitFinances ? "lg:col-span-7" : "lg:col-span-12"}`}
            >
              <PanelHead title="Votre journée" to="/agenda" cta="Voir l'agenda" />
              <DayTimeline events={model.todayEvents} contacts={contacts} />
            </section>

            {voitFinances && (
              <section className="card-soft p-5 md:p-6 lg:col-span-5">
                <PanelHead
                  title={`Trésorerie · ${format(model.thisMonth.date, "MMMM", { locale: fr })}`}
                  to="/finances"
                  cta="Tout voir"
                />
                <p
                  className={`stat-value ${
                    model.thisMonth.net < 0 ? "text-destructive" : "text-foreground"
                  }`}
                >
                  {formatMoney(model.thisMonth.net)}
                </p>
                <p className="stat-label mt-2">Solde du mois</p>

                <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
                  <span>
                    <span className="font-semibold tabular-nums text-success">
                      +{formatMoney(model.thisMonth.recu)}
                    </span>
                    <span className="ml-1.5 text-xs text-muted-foreground">reçus</span>
                  </span>
                  <span>
                    <span className="font-semibold tabular-nums text-destructive">
                      −{formatMoney(model.thisMonth.paye)}
                    </span>
                    <span className="ml-1.5 text-xs text-muted-foreground">payés</span>
                  </span>
                </div>

                <CashTrend months={model.months} />
              </section>
            )}

            <section className="card-soft p-5 md:p-6 lg:col-span-7">
              <PanelHead title="Tâches prioritaires" to="/taches" cta="Tout voir" />
              {model.priorityTasks.length === 0 ? (
                <EmptyInline
                  icon={CheckSquare}
                  title="Rien en attente"
                  description="Toutes vos tâches sont à jour."
                />
              ) : (
                <ul className="space-y-1">
                  {model.priorityTasks.map((t) => {
                    const late = isLate(t);
                    const linked = contacts?.find((c) => c.id === t.contact_id);
                    return (
                      <li key={t.id} className="row-item gap-3">
                        <span
                          aria-hidden
                          className={`h-9 w-1 shrink-0 rounded-full ${
                            t.priority === "haute"
                              ? "bg-destructive"
                              : t.priority === "moyenne"
                                ? "bg-warning"
                                : "bg-border"
                          }`}
                        />
                        {peutModifier && (
                          <Checkbox
                            checked={false}
                            onCheckedChange={(v) => toggleTask(t.id, Boolean(v))}
                            aria-label={`Terminer ${t.title}`}
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{t.title}</p>
                          <p className="mt-0.5 truncate text-xs">
                            <span
                              className={
                                late ? "font-semibold text-destructive" : "text-muted-foreground"
                              }
                            >
                              {t.due_date
                                ? `${late ? "En retard · " : ""}${format(parseISO(t.due_date), "d MMMM", { locale: fr })}`
                                : "Sans échéance"}
                            </span>
                            {linked && (
                              <span className="text-muted-foreground">
                                {" "}
                                · {contactName(linked)}
                              </span>
                            )}
                          </p>
                        </div>
                        <Badge className={priorityMeta(t.priority).class}>
                          {priorityMeta(t.priority).label}
                        </Badge>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="card-soft p-5 md:p-6 lg:col-span-5">
              <PanelHead title="Les 7 prochains jours" to="/agenda" cta="Planifier" />
              <WeekChart days={model.week} />
            </section>

            {voitFinances && (
              <section className="card-soft p-5 md:p-6 lg:col-span-7">
                <PanelHead title="Dernières opérations" to="/finances" cta="Tout voir" />
                {model.recentTx.length === 0 ? (
                  <EmptyInline
                    icon={Wallet}
                    title="Aucune opération enregistrée"
                    description="Notez une somme reçue ou payée pour suivre votre trésorerie."
                  >
                    <Button variant="outline" onClick={() => setTxOpen(true)}>
                      Enregistrer une somme
                    </Button>
                  </EmptyInline>
                ) : (
                  <ul className="space-y-1">
                    {model.recentTx.map((t) => {
                      const recu = t.direction === "recu";
                      const linked = contacts?.find((c) => c.id === t.contact_id);
                      return (
                        <li key={t.id} className="row-item">
                          <span
                            className={`avatar-dot ${
                              recu
                                ? "bg-success/15 text-success"
                                : "bg-destructive/15 text-destructive"
                            }`}
                          >
                            {recu ? "+" : "−"}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">{t.label}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {format(parseISO(t.occurred_on), "d MMMM", { locale: fr })} ·{" "}
                              {txCategoryLabel(t.category)}
                              {linked ? ` · ${contactName(linked)}` : ""}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 text-sm font-semibold tabular-nums ${
                              recu ? "text-success" : "text-destructive"
                            }`}
                          >
                            {recu ? "+" : "−"}
                            {formatMoney(Number(t.amount) || 0, t.currency)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}

            <section
              className={`card-soft p-5 md:p-6 ${voitFinances ? "lg:col-span-5" : "lg:col-span-12"}`}
            >
              <PanelHead title="Contacts récents" to="/contacts" cta="Tous les contacts" />
              {recentContacts.length === 0 ? (
                <EmptyInline
                  icon={Users}
                  title="Aucun contact pour l'instant"
                  description="Vos clients, prospects et partenaires apparaîtront ici."
                />
              ) : (
                <ul className="space-y-1">
                  {recentContacts.map((c) => {
                    const meta = categoryMeta(c.category);
                    return (
                      <li key={c.id}>
                        <Link to="/contacts/$id" params={{ id: c.id }} className="row-item">
                          <span className={`avatar-dot ${meta.avatar}`}>{initials(c)}</span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold">{contactName(c)}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {c.company || meta.label}
                            </p>
                          </div>
                          <Badge className={meta.class}>{meta.label}</Badge>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      <EventDialog open={eventOpen} onOpenChange={setEventOpen} />
      <TaskDialog open={taskOpen} onOpenChange={setTaskOpen} />
      <ContactDialog open={contactOpen} onOpenChange={setContactOpen} />
      <TransactionDialog open={txOpen} onOpenChange={setTxOpen} />
    </div>
  );
}

/**
 * Les projets dont l'échéance est passée.
 *
 * Ils n'apparaissent que s'il y en a : un bandeau d'alerte permanent finit par
 * ne plus être lu, et un tableau de bord vide de problèmes est une bonne
 * nouvelle qu'il faut laisser visible.
 */
function ProjetsEnRetard({
  projets,
  taches,
}: {
  projets: Project[] | undefined;
  taches: Task[] | undefined;
}) {
  const ref = aujourdhui();
  const enRetard = (projets ?? []).filter(
    (p) => p.status === "en_cours" && p.due_on && p.due_on < ref,
  );
  if (enRetard.length === 0) return null;

  return (
    <section className="mt-4 rounded-2xl border border-destructive/40 bg-destructive/10 p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <TriangleAlert className="size-4 shrink-0" />
        {enRetard.length} projet{enRetard.length > 1 ? "s" : ""} en retard
      </h2>
      <ul className="mt-3 space-y-2">
        {enRetard.map((p) => {
          const teinte = projectColor(p.color);
          const a = avancement(tachesDe(taches ?? [], p.id));
          const jours = Math.round((Date.parse(ref) - Date.parse(p.due_on as string)) / 86_400_000);
          return (
            <li key={p.id}>
              <Link
                to="/projets/$id"
                params={{ id: p.id }}
                className="flex items-center gap-3 rounded-xl bg-background/40 px-3 py-2.5 transition-colors hover:bg-background/70"
              >
                <span className={`size-2.5 shrink-0 rounded-full ${teinte.dot}`} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {a.total - a.faites} tâche{a.total - a.faites > 1 ? "s" : ""} restante
                  {a.total - a.faites > 1 ? "s" : ""}
                </span>
                <span className="shrink-0 text-xs font-semibold text-destructive">+{jours} j</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
