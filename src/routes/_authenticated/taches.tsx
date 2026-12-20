import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import {
  endOfWeek,
  format,
  isPast,
  isToday,
  isWithinInterval,
  parseISO,
  startOfDay,
  startOfWeek,
} from "date-fns";
import { fr } from "date-fns/locale";
import {
  Check,
  CheckSquare,
  LayoutGrid,
  List,
  ListFilter,
  MoveRight,
  MoreHorizontal,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";

import { PageHeader } from "@/components/app-shell";
import { EmptyState } from "@/components/empty-state";
import { TaskDialog } from "@/components/task-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { tasksApi, useContacts, useTasks } from "@/lib/data";
import { useDroits } from "@/lib/espace";
import { pourChacune } from "@/lib/lots";
import { chercheur } from "@/lib/recherche";
import { useAuth } from "@/hooks/useAuth";
import { useJour } from "@/hooks/useMaintenant";
import { PastilleResponsable } from "@/components/equipe-ui";
import {
  PRIORITIES,
  STATUSES,
  contactName,
  priorityMeta,
  statusMeta,
  type Contact,
  type Task,
} from "@/lib/solo";
import { notifySuccess, notifyError } from "@/lib/notify";

export const Route = createFileRoute("/_authenticated/taches")({
  head: () => ({
    meta: [
      { title: "Tâches — OCRM" },
      {
        name: "description",
        content: "Organisez vos tâches en liste ou en kanban, par priorité, échéance et statut.",
      },
      { property: "og:title", content: "Tâches — OCRM" },
      { property: "og:description", content: "Votre liste de tâches d'indépendant." },
    ],
  }),
  component: TasksPage,
});

/* ── Aides ───────────────────────────────────────────────────────────────── */

const isLate = (t: Task) =>
  t.status !== "terminee" &&
  !!t.due_date &&
  isPast(startOfDay(parseISO(t.due_date))) &&
  !isToday(parseISO(t.due_date));

const PRIORITY_RANK: Record<string, number> = { haute: 0, moyenne: 1, basse: 2 };

const TIME_FILTERS = [
  { value: "toutes", label: "Toutes" },
  { value: "retard", label: "En retard" },
  { value: "aujourdhui", label: "Aujourd'hui" },
  { value: "semaine", label: "Cette semaine" },
  { value: "sans_echeance", label: "Sans échéance" },
] as const;

type SortKey = "echeance" | "priorite" | "titre" | "creation";
type GroupKey = "aucun" | "statut" | "contact" | "priorite";

/* ── Carte du kanban ─────────────────────────────────────────────────────── */

function KanbanCard({
  task,
  contact,
  onEdit,
  onMove,
  onDragStart,
  peutModifier,
}: {
  task: Task;
  contact: Contact | undefined;
  onEdit: () => void;
  onMove: (status: Task["status"]) => void;
  onDragStart: (e: React.DragEvent) => void;
  /** Un lecteur consulte la carte, sans pouvoir la déplacer. */
  peutModifier: boolean;
}) {
  const late = isLate(task);
  return (
    <div
      draggable={peutModifier}
      onDragStart={onDragStart}
      className={`card-soft p-3 ${peutModifier ? "cursor-grab active:cursor-grabbing" : ""}`}
    >
      <div className="flex items-start gap-2">
        <button onClick={onEdit} className="min-w-0 flex-1 text-left">
          <p
            className={`text-sm font-semibold ${task.status === "terminee" ? "line-through opacity-60" : ""}`}
          >
            {task.title}
          </p>
        </button>
        {peutModifier && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-7 shrink-0" aria-label="Déplacer">
                <MoveRight className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Déplacer vers</DropdownMenuLabel>
              {STATUSES.map((s) => (
                <DropdownMenuItem
                  key={s.value}
                  disabled={task.status === s.value}
                  onSelect={() => onMove(s.value)}
                >
                  {s.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Badge variant="outline" className={priorityMeta(task.priority).class}>
          {priorityMeta(task.priority).label}
        </Badge>
        {task.due_date ? (
          <span
            className={`text-xs ${late ? "font-semibold text-destructive" : "text-muted-foreground"}`}
          >
            {late ? "En retard · " : ""}
            {format(parseISO(task.due_date), "d MMM", { locale: fr })}
          </span>
        ) : null}
        <PastilleResponsable userId={task.assigned_to} className="ml-auto" />
      </div>
      {contact ? (
        <p className="mt-1.5 truncate text-xs text-muted-foreground">{contactName(contact)}</p>
      ) : null}
    </div>
  );
}

/* ── Page ────────────────────────────────────────────────────────────────── */

function TasksPage() {
  const { peutModifier, estEquipe } = useDroits();
  const { user } = useAuth();
  const { data: tasks, isLoading } = useTasks();
  // Dans une équipe, on part de « mes tâches » : c'est ce qu'on ouvre le matin.
  const [qui, setQui] = useState<"moi" | "equipe" | "personne">("moi");
  const { data: contacts } = useContacts();
  const update = tasksApi.useUpdate();
  const remove = tasksApi.useRemove();

  const [view, setView] = useState<"liste" | "kanban">("liste");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("toutes");
  const [timeFilter, setTimeFilter] = useState<string>("toutes");
  const [priority, setPriority] = useState("toutes");
  const [sortKey, setSortKey] = useState<SortKey>("echeance");
  const [groupBy, setGroupBy] = useState<GroupKey>("aucun");

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [createStatus, setCreateStatus] = useState<Task["status"] | undefined>(undefined);
  const [toDelete, setToDelete] = useState<Task | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  // L'état ne sert qu'au trait indicateur. La cible réelle vit dans une
  // référence : au moment du `drop`, un état React peut encore porter la
  // valeur du rendu précédent et la carte partirait en fin de colonne.
  const [dropHint, setDropHint] = useState<{ status: string; index: number } | null>(null);
  const dropTarget = useRef<{ status: string; index: number } | null>(null);

  const aimAt = (status: string, index: number) => {
    dropTarget.current = { status, index };
    setDropHint((h) => (h?.status === status && h.index === index ? h : { status, index }));
  };

  const contactOf = (t: Task) => contacts?.find((c) => c.id === t.contact_id);

  /**
   * Filtres communs aux deux vues. Le filtre de statut ne s'applique qu'en
   * liste : en kanban, les colonnes portent déjà cette information et le
   * masquer viderait les autres colonnes.
   */
  const jour = useJour();
  const filtered = useMemo(() => {
    const trouve = chercheur(query);
    const now = new Date();
    const weekStart = startOfWeek(now, { weekStartsOn: 1 });
    const weekEnd = endOfWeek(now, { weekStartsOn: 1 });

    return (tasks ?? []).filter((t) => {
      if (estEquipe) {
        if (qui === "moi" && t.assigned_to !== user?.id) return false;
        if (qui === "personne" && t.assigned_to) return false;
      }
      if (view === "liste" && statusFilter !== "toutes" && t.status !== statusFilter) return false;
      if (priority !== "toutes" && t.priority !== priority) return false;

      if (timeFilter === "retard" && !isLate(t)) return false;
      if (timeFilter === "aujourdhui" && !(t.due_date && isToday(parseISO(t.due_date))))
        return false;
      if (
        timeFilter === "semaine" &&
        !(
          t.due_date &&
          isWithinInterval(startOfDay(parseISO(t.due_date)), { start: weekStart, end: weekEnd })
        )
      )
        return false;
      if (timeFilter === "sans_echeance" && t.due_date) return false;

      const c = contacts?.find((x) => x.id === t.contact_id);
      return trouve([t.title, t.description, c ? contactName(c) : null]);
    });
    // `jour` : « en retard » et « cette semaine » changent à minuit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    tasks,
    contacts,
    query,
    statusFilter,
    timeFilter,
    priority,
    view,
    estEquipe,
    qui,
    user?.id,
    jour,
  ]);

  const sorted = useMemo(() => {
    const cmp = (a: Task, b: Task) => {
      switch (sortKey) {
        case "priorite":
          return (PRIORITY_RANK[a.priority] ?? 3) - (PRIORITY_RANK[b.priority] ?? 3);
        case "titre":
          return a.title.localeCompare(b.title, "fr");
        case "creation":
          return b.created_at.localeCompare(a.created_at);
        default:
          return (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31");
      }
    };
    return [...filtered].sort((a, b) => {
      // Les tâches terminées descendent toujours en bas de liste.
      if ((a.status === "terminee") !== (b.status === "terminee"))
        return a.status === "terminee" ? 1 : -1;
      return cmp(a, b);
    });
  }, [filtered, sortKey]);

  /** Groupes de la vue liste. Un seul groupe quand le regroupement est désactivé. */
  const groups = useMemo(() => {
    if (groupBy === "aucun") return [{ key: "tout", label: "", items: sorted }];
    const map = new Map<string, { key: string; label: string; items: Task[] }>();
    for (const t of sorted) {
      let key: string;
      let label: string;
      if (groupBy === "statut") {
        key = t.status;
        label = statusMeta(t.status).label;
      } else if (groupBy === "priorite") {
        key = t.priority;
        label = priorityMeta(t.priority).label;
      } else {
        const c = contacts?.find((x) => x.id === t.contact_id);
        key = c?.id ?? "—";
        label = c ? contactName(c) : "Sans contact";
      }
      const g = map.get(key) ?? { key, label, items: [] };
      g.items.push(t);
      map.set(key, g);
    }
    const order = (k: string) =>
      groupBy === "statut"
        ? STATUSES.findIndex((s) => s.value === k)
        : groupBy === "priorite"
          ? (PRIORITY_RANK[k] ?? 3)
          : 0;
    return [...map.values()].sort(
      (a, b) => order(a.key) - order(b.key) || a.label.localeCompare(b.label, "fr"),
    );
  }, [sorted, groupBy, contacts]);

  /** Colonnes du kanban, ordonnées par position manuelle puis par échéance. */
  const columns = useMemo(
    () =>
      STATUSES.map((s) => ({
        ...s,
        items: filtered
          .filter((t) => t.status === s.value)
          .sort(
            (a, b) =>
              a.position - b.position ||
              (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31"),
          ),
      })),
    [filtered],
  );

  // Seules les lignes visibles comptent : après un filtre, « Supprimer » ne doit
  // pas emporter des tâches cochées qu'on ne voit plus.
  const selectedTasks = useMemo(() => sorted.filter((t) => selected.has(t.id)), [sorted, selected]);

  async function setStatus(t: Task, status: Task["status"]) {
    if (t.status === status) return;
    try {
      await update.mutateAsync({
        id: t.id,
        values: {
          status,
          completed_at: status === "terminee" ? new Date().toISOString() : null,
        },
      });
    } catch (err) {
      notifyError("Mise à jour impossible", { description: (err as Error).message });
      return;
    }
    notifySuccess(
      status === "terminee"
        ? "Bien joué, tâche terminée 🎉"
        : `Tâche déplacée vers « ${statusMeta(status).label} »`,
    );
  }

  /**
   * Dépose une tâche à la place visée.
   *
   * On glisse sa position entre celles de ses deux voisines : une seule fiche
   * change. Quand elles sont à égalité (les tâches partent toutes de 0), il
   * n'y a pas de place entre elles : on renumérote alors la colonne.
   */
  async function dropInto(status: Task["status"], index: number, taskId: string) {
    const moved = (tasks ?? []).find((t) => t.id === taskId);
    if (!moved || busy) return;

    const items = columns.find((c) => c.value === status)?.items ?? [];
    const depart = items.findIndex((t) => t.id === taskId);
    const rest = items.filter((t) => t.id !== taskId);
    // `index` est compté dans la colonne telle qu'affichée, carte déplacée
    // comprise : en descendant, la retirer décale la cible d'un cran.
    const vise = depart !== -1 && depart < index ? index - 1 : index;
    const at = Math.max(0, Math.min(vise, rest.length));
    const changedColumn = moved.status !== status;
    if (!changedColumn && at === depart) {
      dropTarget.current = null;
      setDropHint(null);
      return;
    }

    const avant = rest[at - 1]?.position;
    const apres = rest[at]?.position;
    const position =
      avant === undefined
        ? (apres ?? 1) - 1
        : apres === undefined
          ? avant + 1
          : (avant + apres) / 2;
    const placeLibre =
      (avant === undefined || position > avant) && (apres === undefined || position < apres);
    const changement = changedColumn
      ? { status, completed_at: status === "terminee" ? new Date().toISOString() : null }
      : {};

    setBusy(true);
    try {
      if (placeLibre) {
        await update.mutateAsync({ id: moved.id, values: { ...changement, position } });
      } else {
        const ordered = [...rest.slice(0, at), moved, ...rest.slice(at)];
        await pourChacune(
          ordered
            .map((t, i) => ({ t, rang: i + 1 }))
            .filter(({ t, rang }) => t.id === moved.id || t.position !== rang),
          ({ t, rang }) =>
            update.mutateAsync({
              id: t.id,
              values: { ...(t.id === moved.id ? changement : {}), position: rang },
            }),
        );
      }
      if (changedColumn) notifySuccess(`Tâche déplacée vers « ${statusMeta(status).label} »`);
    } catch (err) {
      notifyError("Déplacement impossible", { description: (err as Error).message });
    } finally {
      setBusy(false);
      dropTarget.current = null;
      setDropHint(null);
    }
  }

  const toggleOne = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allShownSelected = sorted.length > 0 && sorted.every((t) => selected.has(t.id));

  /**
   * La sélection multiple est un mode, pas un état permanent.
   *
   * Les cases de ligne n'apparaissent qu'au survol — donc jamais sur un écran
   * tactile. Sans une entrée explicite, la barre « Tout sélectionner » devait
   * rester affichée en permanence pour que la fonction reste atteignable au
   * doigt, et elle encombrait la liste à chaque visite.
   */
  const [modeSelection, setModeSelection] = useState(false);
  const enSelection = modeSelection || selectedTasks.length > 0;
  const quitterSelection = () => {
    setSelected(new Set());
    setModeSelection(false);
  };

  async function bulkStatus(status: string) {
    setBusy(true);
    try {
      await pourChacune(
        selectedTasks.filter((t) => t.status !== status),
        (t) =>
          update.mutateAsync({
            id: t.id,
            values: {
              status: status as Task["status"],
              completed_at: status === "terminee" ? new Date().toISOString() : null,
            },
          }),
      );
      notifySuccess(`Statut appliqué à ${selectedTasks.length} tâche(s)`);
    } catch (err) {
      notifyError("Mise à jour impossible", { description: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function bulkPriority(p: string) {
    setBusy(true);
    try {
      await pourChacune(
        selectedTasks.filter((t) => t.priority !== p),
        (t) => update.mutateAsync({ id: t.id, values: { priority: p as Task["priority"] } }),
      );
      notifySuccess(`Priorité appliquée à ${selectedTasks.length} tâche(s)`);
    } catch (err) {
      notifyError("Mise à jour impossible", { description: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function bulkDelete() {
    setBusy(true);
    try {
      await pourChacune(selectedTasks, (t) => remove.mutateAsync(t.id));
      notifySuccess(`${selectedTasks.length} tâche(s) supprimée(s)`);
      setSelected(new Set());
      setConfirmBulkDelete(false);
    } catch (err) {
      notifyError("Suppression impossible", { description: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  function openNew(status?: Task["status"]) {
    setEditing(null);
    setCreateStatus(status);
    setOpen(true);
  }

  // La recherche a son propre champ visible : elle ne compte pas ici.
  const activeFilterCount =
    (view === "liste" && statusFilter !== "toutes" ? 1 : 0) +
    (timeFilter !== "toutes" ? 1 : 0) +
    (priority !== "toutes" ? 1 : 0);

  const resetFilters = () => {
    setStatusFilter("toutes");
    setTimeFilter("toutes");
    setPriority("toutes");
  };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Tâches"
        description="Ce qu'il reste à faire, par ordre de priorité."
        action={
          peutModifier ? (
            <Button onClick={() => openNew()}>
              <Plus className="size-4" /> Nouvelle tâche
            </Button>
          ) : null
        }
      />

      {/* Barre d'outils : recherche, filtres repliés, affichage. */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un titre, une note, un contact..."
            className="pl-9"
          />
        </div>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline">
              <ListFilter className="size-4" />
              Filtrer
              {activeFilterCount > 0 && (
                <span className="ml-1 inline-flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold tabular-nums text-primary-foreground">
                  {activeFilterCount}
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80">
            <div className="space-y-4">
              {/* En kanban, les colonnes portent déjà le statut. */}
              {view === "liste" && (
                <div>
                  <p className="stat-label mb-2">Statut</p>
                  <div className="flex flex-wrap gap-1.5">
                    {[{ value: "toutes", label: "Tous" }, ...STATUSES].map((s) => (
                      <button
                        key={s.value}
                        onClick={() => setStatusFilter(s.value)}
                        className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                          statusFilter === s.value
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="stat-label mb-2">Échéance</p>
                <div className="flex flex-wrap gap-1.5">
                  {TIME_FILTERS.map((f) => (
                    <button
                      key={f.value}
                      onClick={() => setTimeFilter(f.value)}
                      className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                        timeFilter === f.value
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="stat-label mb-2">Priorité</p>
                <div className="flex flex-wrap gap-1.5">
                  {[{ value: "toutes", label: "Toutes" }, ...PRIORITIES].map((p) => (
                    <button
                      key={p.value}
                      onClick={() => setPriority(p.value)}
                      className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                        priority === p.value
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {activeFilterCount > 0 && (
                <Button variant="outline" size="sm" className="w-full" onClick={resetFilters}>
                  Réinitialiser les filtres
                </Button>
              )}
            </div>
          </PopoverContent>
        </Popover>

        {view === "liste" && (
          <>
            <Select value={sortKey} onValueChange={(v) => setSortKey(v as SortKey)}>
              <SelectTrigger className="w-44" aria-label="Trier les tâches">
                <span className="text-muted-foreground">Tri&nbsp;:&nbsp;</span>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="echeance">Échéance</SelectItem>
                <SelectItem value="priorite">Priorité</SelectItem>
                <SelectItem value="titre">Titre</SelectItem>
                <SelectItem value="creation">Plus récentes</SelectItem>
              </SelectContent>
            </Select>
            <Select value={groupBy} onValueChange={(v) => setGroupBy(v as GroupKey)}>
              <SelectTrigger className="w-48" aria-label="Regrouper les tâches">
                <span className="text-muted-foreground">Groupe&nbsp;:&nbsp;</span>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="aucun">Aucun</SelectItem>
                <SelectItem value="statut">Statut</SelectItem>
                <SelectItem value="contact">Contact</SelectItem>
                <SelectItem value="priorite">Priorité</SelectItem>
              </SelectContent>
            </Select>
          </>
        )}

        {estEquipe && (
          <div
            className="inline-flex rounded-lg border border-border p-0.5"
            role="group"
            aria-label="Tâches de qui"
          >
            {(
              [
                { value: "moi", label: "Mes tâches" },
                { value: "equipe", label: "Toute l'équipe" },
                { value: "personne", label: "Non attribuées" },
              ] as const
            ).map((v) => (
              <button
                key={v.value}
                onClick={() => setQui(v.value)}
                aria-pressed={qui === v.value}
                className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                  qui === v.value
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}

        <div className="inline-flex rounded-lg border border-border p-0.5">
          {(
            [
              { value: "liste", label: "Liste", icon: List },
              { value: "kanban", label: "Kanban", icon: LayoutGrid },
            ] as const
          ).map((v) => (
            <button
              key={v.value}
              onClick={() => setView(v.value)}
              aria-pressed={view === v.value}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors ${
                view === v.value
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <v.icon className="size-4" /> {v.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ce qui est filtré reste visible même popover fermé. */}
      {activeFilterCount > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {view === "liste" && statusFilter !== "toutes" && (
            <button
              onClick={() => setStatusFilter("toutes")}
              className="inline-flex items-center gap-1 rounded-full bg-primary/15 py-1 pl-2.5 pr-1.5 text-xs font-semibold text-primary"
            >
              {statusMeta(statusFilter).label}
              <X className="size-3" />
            </button>
          )}
          {timeFilter !== "toutes" && (
            <button
              onClick={() => setTimeFilter("toutes")}
              className="inline-flex items-center gap-1 rounded-full bg-primary/15 py-1 pl-2.5 pr-1.5 text-xs font-semibold text-primary"
            >
              {TIME_FILTERS.find((f) => f.value === timeFilter)?.label}
              <X className="size-3" />
            </button>
          )}
          {priority !== "toutes" && (
            <button
              onClick={() => setPriority("toutes")}
              className="inline-flex items-center gap-1 rounded-full bg-primary/15 py-1 pl-2.5 pr-1.5 text-xs font-semibold text-primary"
            >
              Priorité {priorityMeta(priority).label.toLowerCase()}
              <X className="size-3" />
            </button>
          )}
          <button
            onClick={resetFilters}
            className="ml-1 text-xs text-muted-foreground underline-offset-4 hover:underline"
          >
            Tout effacer
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title={tasks?.length ? "Aucune tâche dans ce filtre" : "Aucune tâche"}
          description={
            tasks?.length
              ? "Changez de filtre pour voir vos autres tâches."
              : "Notez ce que vous devez faire pour ne rien oublier."
          }
        >
          {tasks?.length || !peutModifier ? null : (
            <Button onClick={() => openNew()}>Créer une tâche</Button>
          )}
        </EmptyState>
      ) : view === "liste" ? (
        <>
          {/* Une seule ligne : elle devient la barre d'actions groupées dès
              qu'une tâche est cochée, au lieu d'en empiler deux. */}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {!peutModifier ? null : !enSelection ? (
              <button
                onClick={() => setModeSelection(true)}
                className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                Sélectionner…
              </button>
            ) : (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <Checkbox
                  checked={allShownSelected}
                  onCheckedChange={() =>
                    setSelected((s) => {
                      const next = new Set(s);
                      if (allShownSelected) sorted.forEach((t) => next.delete(t.id));
                      else sorted.forEach((t) => next.add(t.id));
                      return next;
                    })
                  }
                  aria-label="Tout sélectionner"
                />
                {selectedTasks.length > 0 ? (
                  <span className="font-semibold tabular-nums text-foreground">
                    {selectedTasks.length} sélectionnée{selectedTasks.length > 1 ? "s" : ""}
                  </span>
                ) : (
                  <>Tout sélectionner ({sorted.length})</>
                )}
              </label>
            )}

            {enSelection && (
              <>
                <div className="flex flex-1 flex-wrap gap-2">
                  {/* `value=""` : ce sont des actions, pas des états. Sans lui,
                      rechoisir la même valeur pour un autre lot ne faisait rien. */}
                  <Select
                    value=""
                    onValueChange={bulkStatus}
                    disabled={busy || selectedTasks.length === 0}
                  >
                    <SelectTrigger className="h-9 w-44" aria-label="Changer le statut">
                      <SelectValue placeholder="Changer le statut" />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUSES.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value=""
                    onValueChange={bulkPriority}
                    disabled={busy || selectedTasks.length === 0}
                  >
                    <SelectTrigger className="h-9 w-44" aria-label="Changer la priorité">
                      <SelectValue placeholder="Changer la priorité" />
                    </SelectTrigger>
                    <SelectContent>
                      {PRIORITIES.map((p) => (
                        <SelectItem key={p.value} value={p.value}>
                          {p.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy || selectedTasks.length === 0}
                    onClick={() => setConfirmBulkDelete(true)}
                  >
                    <Trash2 className="size-4" /> Supprimer
                  </Button>
                </div>
                <Button size="sm" variant="ghost" onClick={quitterSelection}>
                  <X className="size-4" /> Annuler
                </Button>
              </>
            )}
          </div>

          <div className="space-y-6">
            {groups.map((g) => (
              <div key={g.key}>
                {g.label ? (
                  <h2 className="stat-label mb-2">
                    {g.label} · {g.items.length}
                  </h2>
                ) : null}
                <ul className="space-y-2">
                  {g.items.map((t) => {
                    const done = t.status === "terminee";
                    const late = isLate(t);
                    const linked = contactOf(t);
                    return (
                      <li key={t.id} className="card-soft group flex items-start gap-3 p-4">
                        {/* La case de sélection ne s'affiche qu'au survol ou en
                            mode sélection : côte à côte en permanence, elle se
                            confondait avec le bouton « terminer ». */}
                        {peutModifier && (
                          <Checkbox
                            className={`mt-1 transition-opacity ${
                              enSelection || selected.has(t.id)
                                ? "opacity-100"
                                : "opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
                            }`}
                            checked={selected.has(t.id)}
                            onCheckedChange={() => toggleOne(t.id)}
                            aria-label={`Sélectionner ${t.title}`}
                          />
                        )}
                        <button
                          onClick={() => setStatus(t, done ? "a_faire" : "terminee")}
                          disabled={!peutModifier}
                          aria-label={
                            !peutModifier
                              ? done
                                ? "Tâche terminée"
                                : "Tâche à faire"
                              : done
                                ? `Rouvrir ${t.title}`
                                : `Terminer ${t.title}`
                          }
                          className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors disabled:cursor-default ${
                            done
                              ? "border-success bg-success text-success-foreground"
                              : peutModifier
                                ? "border-muted-foreground/40 hover:border-primary"
                                : "border-muted-foreground/40"
                          }`}
                        >
                          {done ? <Check className="size-3" strokeWidth={3} /> : null}
                        </button>
                        <div className="min-w-0 flex-1">
                          <p className={`font-medium ${done ? "line-through opacity-60" : ""}`}>
                            {t.title}
                          </p>
                          {t.description ? (
                            <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">
                              {t.description}
                            </p>
                          ) : null}
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline" className={priorityMeta(t.priority).class}>
                              {priorityMeta(t.priority).label}
                            </Badge>
                            <Badge variant="outline" className={statusMeta(t.status).class}>
                              {statusMeta(t.status).label}
                            </Badge>
                            {t.due_date ? (
                              <span
                                className={`text-xs ${late ? "font-medium text-destructive" : "text-muted-foreground"}`}
                              >
                                {late ? "En retard · " : ""}
                                {format(parseISO(t.due_date), "d MMM yyyy", { locale: fr })}
                              </span>
                            ) : null}
                            {linked ? (
                              <span className="text-xs text-muted-foreground">
                                · {contactName(linked)}
                              </span>
                            ) : null}
                            <PastilleResponsable userId={t.assigned_to} className="ml-auto" />
                          </div>
                        </div>
                        {/* La suppression passe par le menu de débordement.
                            Une corbeille posée à côté du crayon sur chaque
                            ligne, c'est un geste irréversible à un doigt du
                            geste le plus courant. */}
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={peutModifier ? "Modifier" : "Voir le détail"}
                            onClick={() => {
                              setEditing(t);
                              setOpen(true);
                            }}
                          >
                            {peutModifier ? (
                              <Pencil className="size-4" />
                            ) : (
                              <Eye className="size-4" />
                            )}
                          </Button>
                          {peutModifier && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" aria-label="Autres actions">
                                  <MoreHorizontal className="size-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  className="text-destructive"
                                  onClick={() => setToDelete(t)}
                                >
                                  <Trash2 className="mr-2 size-4" />
                                  Supprimer
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {columns.map((col) => (
            <section
              key={col.value}
              onDragOver={(e) => {
                e.preventDefault();
                // Survol de la colonne hors d'une carte : on vise la fin.
                if (dropTarget.current?.status !== col.value) aimAt(col.value, col.items.length);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  dropTarget.current = null;
                  setDropHint(null);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData("text/plain");
                const aim = dropTarget.current;
                const index = aim && aim.status === col.value ? aim.index : col.items.length;
                if (id && peutModifier) dropInto(col.value, index, id);
              }}
              className="rounded-2xl bg-muted/30 p-3"
            >
              <header className="mb-3 flex items-center justify-between">
                <h2 className="inline-flex items-center gap-2 text-sm font-semibold">
                  <span className={`size-2 rounded-full ${col.dot}`} />
                  {col.label}
                </h2>
                <div className="flex items-center gap-1">
                  <span className="rounded-full bg-background px-2 py-0.5 text-xs tabular-nums text-muted-foreground">
                    {col.items.length}
                  </span>
                  {peutModifier && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      aria-label={`Ajouter une tâche dans ${col.label}`}
                      onClick={() => openNew(col.value)}
                    >
                      <Plus className="size-4" />
                    </Button>
                  )}
                </div>
              </header>

              <div className="space-y-2">
                {col.items.map((t, i) => (
                  <div
                    key={t.id}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const rect = e.currentTarget.getBoundingClientRect();
                      const after = e.clientY > rect.top + rect.height / 2;
                      aimAt(col.value, after ? i + 1 : i);
                    }}
                  >
                    {dropHint?.status === col.value && dropHint.index === i && (
                      <div aria-hidden className="mb-2 h-0.5 rounded-full bg-primary" />
                    )}
                    <KanbanCard
                      task={t}
                      contact={contactOf(t)}
                      onEdit={() => {
                        setEditing(t);
                        setOpen(true);
                      }}
                      onMove={(s) => setStatus(t, s)}
                      onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}
                      peutModifier={peutModifier}
                    />
                  </div>
                ))}
                {dropHint?.status === col.value && dropHint.index >= col.items.length && (
                  <div aria-hidden className="h-0.5 rounded-full bg-primary" />
                )}
                {col.items.length === 0 && (
                  <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
                    Déposez une tâche ici
                  </p>
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      <TaskDialog
        open={open}
        onOpenChange={setOpen}
        task={editing}
        defaultStatus={editing ? undefined : createStatus}
      />

      <AlertDialog open={!!toDelete} onOpenChange={(v) => !v && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette tâche ?</AlertDialogTitle>
            <AlertDialogDescription>
              « {toDelete?.title} » sera définitivement supprimée. Cette action est irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!toDelete) return;
                try {
                  await remove.mutateAsync(toDelete.id);
                  notifySuccess("Tâche supprimée");
                } catch (err) {
                  notifyError("Suppression impossible", { description: (err as Error).message });
                } finally {
                  setToDelete(null);
                }
              }}
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmBulkDelete} onOpenChange={setConfirmBulkDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Supprimer {selectedTasks.length} tâche{selectedTasks.length > 1 ? "s" : ""} ?
            </AlertDialogTitle>
            <AlertDialogDescription>Cette action est irréversible.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={bulkDelete}>Supprimer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
