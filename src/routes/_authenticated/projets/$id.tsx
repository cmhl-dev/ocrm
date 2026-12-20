import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { addDays, format, parseISO, startOfDay } from "date-fns";
import { fr } from "date-fns/locale";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Circle,
  Pencil,
  Trash2,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { EmptyInline } from "@/components/empty-state";
import { Historique } from "@/components/equipe-ui";

import { ProjectDialog } from "@/components/project-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import {
  projectsApi,
  useContacts,
  useEvents,
  useProfile,
  useProjects,
  useTasks,
  useTransactions,
} from "@/lib/data";
import {
  avancement,
  bilan,
  evenementsDe,
  operationsDe,
  projectColor,
  projectStatusMeta,
  tachesDe,
  verdict,
} from "@/lib/projets";
import { formatHeures as heures, heuresParJour } from "@/lib/agenda";
import {
  CAPACITE_PAR_DEFAUT,
  contactName,
  formatMoney,
  statusMeta,
  type EventRow,
  type Task,
} from "@/lib/solo";
import { useDroits, useMembres } from "@/lib/espace";
import { notifyError, notifySuccess } from "@/lib/notify";
import { useJour } from "@/hooks/useMaintenant";

export const Route = createFileRoute("/_authenticated/projets/$id")({
  head: () => ({
    meta: [
      { title: "Projet — OCRM" },
      { name: "description", content: "Avancement, échéance et budget d'un projet." },
    ],
  }),
  component: FicheProjet,
});

const jour = (d: string | null) => (d ? format(parseISO(d), "d MMMM yyyy", { locale: fr }) : "—");

/**
 * Heures déjà engagées d'ici une date, tous projets confondus.
 *
 * Sans ce chiffre, on comparerait le reste à faire à une capacité théorique et
 * on conclurait toujours que le projet tient. C'est le plan de charge qui rend
 * le verdict crédible. Les tâches du projet lui-même en sont exclues : elles
 * forment le reste à faire qu'on lui compare, les compter ici doublerait.
 */
function heuresDejaPrises(
  projetId: string,
  evenements: EventRow[],
  taches: Task[],
  echeance: string,
  /** Capacité hebdomadaire de la personne qui porte l'événement. */
  capaciteDe: (e: EventRow) => number,
) {
  const debut = startOfDay(new Date());
  // La veille de l'échéance : c'est le nombre de jours que compte le verdict.
  const fin = addDays(parseISO(echeance), -1);
  if (fin < debut) return 0;

  let total = 0;
  for (const e of evenements) {
    if (e.status === "annule") continue;
    for (const j of heuresParJour(e, debut, fin, capaciteDe(e))) total += j.heures;
  }
  for (const t of taches) {
    // En retard compris : ce travail reste à faire, et passera avant.
    if (t.project_id === projetId || t.status === "terminee" || !t.due_date) continue;
    if (t.due_date <= echeance) total += (t.estimated_minutes ?? 0) / 60;
  }
  return total;
}

function FicheProjet() {
  const { id } = Route.useParams();
  const navigate = useNavigate();

  const { data: projets, isLoading } = useProjects();
  const { data: taches = [] } = useTasks();
  const { data: evenements = [] } = useEvents();
  const { data: operations = [] } = useTransactions();
  const { voitFinances, estEquipe, peutModifier } = useDroits();
  const { data: contacts = [] } = useContacts();
  const { data: profile } = useProfile();
  const supprimer = projectsApi.useRemove();

  const [ouvreEditeur, setOuvreEditeur] = useState(false);
  const [aSupprimer, setASupprimer] = useState(false);

  const projet = projets?.find((p) => p.id === id);
  const { data: membres = [] } = useMembres();
  // Dans une équipe, l'échéance se juge sur la capacité de tous ses membres.
  const capacite =
    estEquipe && membres.length > 0
      ? membres.reduce((n, m) => n + (m.weekly_capacity_hours ?? CAPACITE_PAR_DEFAUT), 0)
      : (profile?.weekly_capacity_hours ?? CAPACITE_PAR_DEFAUT);
  const maCapacite = profile?.weekly_capacity_hours ?? CAPACITE_PAR_DEFAUT;
  const ref = useJour();

  const mesTaches = useMemo(() => tachesDe(taches, id), [taches, id]);
  const mesEvenements = useMemo(() => evenementsDe(evenements, id), [evenements, id]);
  const mesOperations = useMemo(() => operationsDe(operations, id), [operations, id]);

  const a = useMemo(() => avancement(mesTaches), [mesTaches]);
  const b = useMemo(() => bilan(mesOperations, projet?.budget_ht ?? null), [mesOperations, projet]);

  const v = useMemo(() => {
    if (!projet) return null;
    // Une journée de congé prend la journée de son titulaire, pas celle de
    // toute l'équipe : chaque événement se mesure à la capacité de qui le porte.
    const capaciteDe = (e: EventRow) =>
      estEquipe && e.assigned_to
        ? (membres.find((m) => m.id === e.assigned_to)?.weekly_capacity_hours ??
          CAPACITE_PAR_DEFAUT)
        : maCapacite;
    const prises = projet.due_on
      ? heuresDejaPrises(projet.id, evenements, taches, projet.due_on, capaciteDe)
      : 0;
    return verdict(projet, a, capacite, prises, ref);
  }, [projet, a, capacite, maCapacite, estEquipe, membres, evenements, taches, ref]);

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-32 rounded-2xl" />
      </div>
    );
  }

  if (!projet) {
    return (
      <div className="card-soft p-10 text-center">
        <p className="font-semibold">Ce projet n'existe plus</p>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Il a peut-être été supprimé depuis un autre appareil.
        </p>
        <Button asChild className="mt-6">
          <Link to="/projets">Retour aux projets</Link>
        </Button>
      </div>
    );
  }

  const teinte = projectColor(projet.color);
  const meta = projectStatusMeta(projet.status);
  const client = projet.contact_id ? contacts.find((c) => c.id === projet.contact_id) : undefined;

  return (
    <div className="space-y-6">
      <Link
        to="/projets"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Projets
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className={`mt-2.5 size-3 shrink-0 rounded-full ${teinte.dot}`} />
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{projet.name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {client ? contactName(client) : "Sans client"} · du {jour(projet.starts_on)} au{" "}
              {jour(projet.due_on)}
            </p>
            <Historique fiche={projet} className="mt-1" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge className={meta.class}>{meta.label}</Badge>
          {peutModifier && (
            <>
              <Button variant="outline" size="sm" onClick={() => setOuvreEditeur(true)}>
                <Pencil className="mr-1.5 size-4" />
                Modifier
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setASupprimer(true)}
                aria-label="Supprimer"
              >
                <Trash2 className="size-4" />
              </Button>
            </>
          )}
        </div>
      </div>

      {projet.description ? (
        <p className="text-sm text-muted-foreground">{projet.description}</p>
      ) : null}

      {/* Le verdict : la seule chose qu'on ne trouve nulle part ailleurs. */}
      {v ? <Verdict v={v} /> : null}

      <div className={`grid gap-3 ${voitFinances ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        <div className="card-soft @container p-4">
          <p className="stat-value-carte">{Math.round(a.part * 100)} %</p>
          <p className="stat-label mt-1">
            {a.faites} / {a.total} tâche{a.total > 1 ? "s" : ""}
          </p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
            <div className={teinte.dot} style={{ width: `${a.part * 100}%`, height: "100%" }} />
          </div>
        </div>
        <div className="card-soft @container p-4">
          <p className="stat-value-carte">{heures(a.minutesRestantes / 60)}</p>
          <p className="stat-label mt-1">Reste à faire</p>
          {a.sansEstimation > 0 ? (
            <p className="mt-2 text-xs text-warning">
              {a.sansEstimation} tâche{a.sansEstimation > 1 ? "s" : ""} sans estimation
            </p>
          ) : null}
        </div>
        {voitFinances && (
          <div className="card-soft @container p-4">
            <p className={`stat-value-carte ${b.marge < 0 ? "text-destructive" : ""}`}>
              {formatMoney(b.marge)}
            </p>
            <p className="stat-label mt-1">Marge</p>
            <p className="mt-2 text-xs text-muted-foreground">
              {formatMoney(b.encaisse)} reçus · {formatMoney(b.depense)} payés
              {projet.budget_ht != null ? ` · reste ${formatMoney(b.reste)}` : ""}
            </p>
          </div>
        )}
      </div>

      <Bloc titre="Tâches" vide="Aucune tâche rattachée à ce projet.">
        {mesTaches.map((t) => {
          const s = statusMeta(t.status);
          const fini = t.status === "terminee";
          return (
            <li key={t.id} className="row-item flex items-center gap-3">
              {fini ? (
                <CheckCircle2 className="size-4 shrink-0 text-success" />
              ) : (
                <Circle className="size-4 shrink-0 text-muted-foreground" />
              )}
              <span
                className={`min-w-0 flex-1 truncate ${fini ? "text-muted-foreground line-through" : ""}`}
              >
                {t.title}
              </span>
              {t.estimated_minutes ? (
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {heures(t.estimated_minutes / 60)}
                </span>
              ) : null}
              <Badge className={s.class}>{s.short}</Badge>
            </li>
          );
        })}
      </Bloc>

      <Bloc titre="Rendez-vous" vide="Aucun rendez-vous rattaché." icone={CalendarDays}>
        {mesEvenements.map((e) => (
          <li key={e.id} className="row-item flex items-center gap-3">
            <span className="min-w-0 flex-1 truncate">{e.title}</span>
            <span className="shrink-0 text-xs text-muted-foreground first-letter:uppercase">
              {format(parseISO(e.starts_at), "EEE d MMM", { locale: fr })}
            </span>
          </li>
        ))}
      </Bloc>

      {voitFinances && (
        <Bloc titre="Opérations" vide="Aucune opération rattachée." icone={Wallet}>
          {mesOperations.map((o) => (
            <li key={o.id} className="row-item flex items-center gap-3">
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              <span
                className={`shrink-0 font-medium tabular-nums ${o.direction === "recu" ? "text-success" : "text-destructive"}`}
              >
                {o.direction === "recu" ? "+" : "−"}
                {formatMoney(Number(o.amount), o.currency)}
              </span>
            </li>
          ))}
        </Bloc>
      )}

      <ProjectDialog open={ouvreEditeur} onOpenChange={setOuvreEditeur} project={projet} />

      <AlertDialog open={aSupprimer} onOpenChange={setASupprimer}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce projet ?</AlertDialogTitle>
            <AlertDialogDescription>
              Les tâches, rendez-vous et opérations rattachés ne sont pas supprimés : ils
              redeviennent simplement libres de tout projet.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                try {
                  await supprimer.mutateAsync(projet.id);
                } catch (err) {
                  notifyError("Suppression impossible", { description: (err as Error).message });
                  return;
                }
                notifySuccess("Projet supprimé");
                navigate({ to: "/projets" });
              }}
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** Bandeau de tenue de l'échéance. */
function Verdict({ v }: { v: NonNullable<ReturnType<typeof verdict>> }) {
  if (v.etat === "sans_echeance") return null;

  if (v.etat === "sans_estimation") {
    return (
      <div className="rounded-2xl border border-border bg-muted/40 p-4 text-sm">
        <p className="font-semibold">Impossible de se prononcer</p>
        <p className="mt-1 text-muted-foreground">
          Les tâches restantes n'ont pas d'estimation. Renseignez-les pour savoir si l'échéance
          tient.
        </p>
      </div>
    );
  }

  if (v.etat === "depasse") {
    return (
      <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
        <p className="flex items-center gap-2 font-semibold">
          <TriangleAlert className="size-4 shrink-0" />
          Échéance dépassée de {v.joursDeRetard} jour{v.joursDeRetard > 1 ? "s" : ""}
        </p>
      </div>
    );
  }

  const tendu = v.etat === "tendu";
  return (
    <div
      className={`rounded-2xl border p-4 text-sm ${tendu ? "border-warning/40 bg-warning/10" : "border-success/40 bg-success/10"}`}
    >
      <p className="flex items-center gap-2 font-semibold">
        {tendu ? <TriangleAlert className="size-4 shrink-0" /> : null}
        {tendu ? "L'échéance sera difficile à tenir" : "L'échéance est tenable"}
      </p>
      <p className="mt-1 text-muted-foreground">
        {heures(v.heuresRestantes)} de travail restant, pour {heures(v.heuresDisponibles)}{" "}
        réellement disponibles d'ici là — le reste de votre capacité est déjà pris ailleurs.
      </p>
    </div>
  );
}

/** Section repliée sur une liste, avec son message de vide. */
function Bloc({
  titre,
  vide,
  icone: Icone,
  children,
}: {
  titre: string;
  vide: string;
  icone?: typeof CalendarDays;
  children: React.ReactNode[];
}) {
  return (
    <section>
      <h2 className="mb-2 flex items-center gap-2 font-semibold">
        {Icone ? <Icone className="size-4 text-muted-foreground" /> : null}
        {titre}
        <span className="text-sm font-normal text-muted-foreground">({children.length})</span>
      </h2>
      {children.length === 0 ? (
        <div className="card-soft">
          <EmptyInline icon={Icone ?? CheckSquare} title={vide} />
        </div>
      ) : (
        <ul className="space-y-2">{children}</ul>
      )}
    </section>
  );
}
