import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { addWeeks, endOfWeek, format, isWithinInterval, parseISO, startOfWeek } from "date-fns";
import { fr } from "date-fns/locale";
import { Gauge, TriangleAlert } from "lucide-react";

import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatHeures as heures, heuresParJour } from "@/lib/agenda";
import { useEvents, useProfile, useProjects, useTasks, useUpdateProfile } from "@/lib/data";
import { aujourdhui, projectColor, type Project } from "@/lib/projets";
import { CAPACITE_PAR_DEFAUT, type EventRow, type Task } from "@/lib/solo";
import { nomMembre, useDroits, useMembres } from "@/lib/espace";
import { notifyError, notifySuccess, notifyValidation } from "@/lib/notify";
import { useAuth } from "@/hooks/useAuth";
import { useJour } from "@/hooks/useMaintenant";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/plan-de-charge")({
  head: () => ({
    meta: [
      { title: "Plan de charge — OCRM" },
      {
        name: "description",
        content:
          "Ce qui est déjà pris, ce qu'il reste, semaine par semaine. De quoi répondre avant de dire oui.",
      },
      { property: "og:title", content: "Plan de charge — OCRM" },
      { property: "og:description", content: "Votre capacité disponible sur huit semaines." },
    ],
  }),
  component: PlanDeChargePage,
});

/** Nombre de semaines projetées. Au-delà, l'agenda d'un indépendant est vide. */
const HORIZON = 8;

type Semaine = {
  debut: Date;
  fin: Date;
  heuresRdv: number;
  heuresTaches: number;
  nonEstimees: number;
  /** Heures de la semaine par projet. La clé nulle porte le hors-projet. */
  parProjet: Map<string | null, number>;
};

/**
 * Répartit rendez-vous et tâches sur les semaines à venir.
 *
 * Les deux sources ne se mesurent pas de la même façon : un événement occupe
 * une plage réelle dans le calendrier, une tâche ne porte qu'une échéance. On
 * impute donc la tâche à la semaine où elle est due — c'est une approximation,
 * mais c'est celle que fait l'utilisateur dans sa tête. Une tâche en retard
 * reste à faire : elle pèse sur la semaine en cours.
 */
function construireSemaines(
  events: EventRow[],
  tasks: Task[],
  /** Capacité hebdomadaire de la personne qui porte l'événement. */
  capaciteDe: (e: EventRow) => number,
): Semaine[] {
  const base = startOfWeek(new Date(), { weekStartsOn: 1 });
  const semaines: Semaine[] = Array.from({ length: HORIZON }, (_, i) => {
    const debut = addWeeks(base, i);
    return {
      debut,
      fin: endOfWeek(debut, { weekStartsOn: 1 }),
      heuresRdv: 0,
      heuresTaches: 0,
      nonEstimees: 0,
      parProjet: new Map<string | null, number>(),
    };
  });

  const horizon = semaines[HORIZON - 1]!.fin;

  const trouver = (d: Date) =>
    semaines.find((s) => isWithinInterval(d, { start: s.debut, end: s.fin }));

  const cumuler = (s: Semaine, projet: string | null, heures: number) =>
    s.parProjet.set(projet, (s.parProjet.get(projet) ?? 0) + heures);

  for (const e of events) {
    if (e.status === "annule") continue;
    for (const { jour, heures: h } of heuresParJour(e, base, horizon, capaciteDe(e))) {
      const s = trouver(jour);
      if (!s) continue;
      s.heuresRdv += h;
      cumuler(s, e.project_id, h);
    }
  }

  const ref = aujourdhui();

  for (const t of tasks) {
    if (t.status === "terminee" || !t.due_date) continue;
    const s = t.due_date < ref ? semaines[0] : trouver(parseISO(t.due_date));
    if (!s) continue;
    if (t.estimated_minutes) {
      s.heuresTaches += t.estimated_minutes / 60;
      cumuler(s, t.project_id, t.estimated_minutes / 60);
    } else {
      s.nonEstimees += 1;
    }
  }

  return semaines;
}

function PlanDeChargePage() {
  const { data: events = [], isLoading: chargeEvents } = useEvents();
  const { data: tasks = [], isLoading: chargeTasks } = useTasks();
  const { data: profile } = useProfile();
  const { data: projets = [] } = useProjects();
  const majProfil = useUpdateProfile();
  const { estEquipe } = useDroits();
  const { user } = useAuth();
  const { data: membres = [] } = useMembres();

  // Dans une équipe : la charge d'une personne (« moi » par défaut), ou de
  // toute l'équipe. Dans l'espace personnel, tout est à soi.
  const [vue, setVue] = useState<string>("moi");
  const cible = vue === "moi" ? (user?.id ?? null) : vue;
  const maCapacite = profile?.weekly_capacity_hours ?? CAPACITE_PAR_DEFAUT;
  const capaciteDe = (id: string | null | undefined) =>
    !id || id === user?.id
      ? maCapacite
      : (membres.find((m) => m.id === id)?.weekly_capacity_hours ?? CAPACITE_PAR_DEFAUT);
  const vueEquipe = estEquipe && vue === "equipe";
  const capacite = !estEquipe
    ? maCapacite
    : vueEquipe
      ? membres.reduce((n, m) => n + capaciteDe(m.id), 0) || maCapacite
      : capaciteDe(cible);
  const garder = (x: { assigned_to: string | null }) =>
    !estEquipe || vueEquipe || x.assigned_to === cible;
  const [saisieCapacite, setSaisieCapacite] = useState("");
  const [reglage, setReglage] = useState(false);

  // La semaine de départ avance avec le calendrier, même page ouverte.
  const jour = useJour();
  const semaines = useMemo(
    () =>
      construireSemaines(events.filter(garder), tasks.filter(garder), (e) =>
        capaciteDe(e.assigned_to),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [events, tasks, capacite, cible, vueEquipe, estEquipe, membres, jour],
  );

  /** En vue d'équipe, ce qui n'est attribué à personne (à répartir). */
  const nonAttribue = useMemo(() => {
    if (!vueEquipe) return 0;
    const libres = (x: { assigned_to: string | null }) => !x.assigned_to;
    const s = construireSemaines(events.filter(libres), tasks.filter(libres), () => maCapacite);
    return s.reduce((n, w) => n + w.heuresRdv + w.heuresTaches, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vueEquipe, events, tasks, maCapacite, jour]);
  const modifieSaCapacite = !estEquipe || vue === "moi";

  const total = useMemo(() => {
    let pris = 0;
    let nonEstimees = 0;
    let surcharge = 0;
    for (const s of semaines) {
      const occupe = s.heuresRdv + s.heuresTaches;
      pris += Math.min(occupe, capacite);
      nonEstimees += s.nonEstimees;
      if (occupe > capacite) surcharge += 1;
    }
    return { libre: Math.max(0, capacite * HORIZON - pris), nonEstimees, surcharge };
  }, [semaines, capacite]);

  /** Tâches que le plan ne peut pas placer, ou qu'il reporte sur cette semaine. */
  const hors = useMemo(() => {
    const ref = aujourdhui();
    const ouvertes = tasks.filter((t) => garder(t) && t.status !== "terminee");
    return {
      sansDate: ouvertes.filter((t) => !t.due_date).length,
      enRetard: ouvertes.filter((t) => t.due_date && t.due_date < ref).length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, cible, vueEquipe, estEquipe]);

  const enCours = chargeEvents || chargeTasks;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plan de charge"
        description="Ce qui est déjà pris, ce qu'il reste. Avant de dire oui."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {estEquipe && (
              <Select value={vue} onValueChange={setVue}>
                <SelectTrigger className="w-52" aria-label="Charge de qui">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="moi">Ma charge</SelectItem>
                  {membres
                    .filter((m) => m.id !== user?.id)
                    .map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {nomMembre(m)}
                      </SelectItem>
                    ))}
                  <SelectItem value="equipe">Toute l'équipe</SelectItem>
                </SelectContent>
              </Select>
            )}
            {modifieSaCapacite ? (
              <Popover
                open={reglage}
                onOpenChange={(o) => {
                  setReglage(o);
                  // Une saisie abandonnée ne doit pas resservir à la prochaine ouverture.
                  setSaisieCapacite("");
                }}
              >
                <PopoverTrigger asChild>
                  <Button variant="outline">
                    <Gauge className="mr-1.5 size-4" />
                    {capacite} h / semaine
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-64 space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="capacite">Votre capacité hebdomadaire</Label>
                    <Input
                      id="capacite"
                      inputMode="numeric"
                      defaultValue={capacite}
                      onChange={(e) => setSaisieCapacite(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Le temps que vous pouvez réellement consacrer au travail facturable.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      // Champ non touché : on enregistre la valeur affichée.
                      const saisie = saisieCapacite.trim() || String(capacite);
                      const h = Number(saisie.replace(",", "."));
                      if (!Number.isFinite(h) || h < 1 || h > 90) {
                        notifyValidation("Indiquez un nombre d'heures entre 1 et 90.");
                        return;
                      }
                      majProfil.mutate({ weekly_capacity_hours: Math.round(h) } as never, {
                        onSuccess: () => {
                          setReglage(false);
                          notifySuccess("Capacité enregistrée");
                        },
                        onError: (err) =>
                          notifyError("Enregistrement impossible", {
                            description: (err as Error).message,
                          }),
                      });
                    }}
                  >
                    Enregistrer
                  </Button>
                </PopoverContent>
              </Popover>
            ) : (
              <span className="inline-flex items-center rounded-md border border-border px-3 py-2 text-sm">
                <Gauge className="mr-1.5 size-4" />
                {capacite} h / semaine{vueEquipe ? " (équipe)" : ""}
              </span>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="card-soft p-4">
          <p className="stat-value">{heures(total.libre)}</p>
          <p className="stat-label mt-1">Disponible sur {HORIZON} semaines</p>
        </div>
        <div className="card-soft p-4">
          <p className={`stat-value ${total.surcharge > 0 ? "text-destructive" : ""}`}>
            {total.surcharge}
          </p>
          <p className="stat-label mt-1">Semaine{total.surcharge > 1 ? "s" : ""} en surcharge</p>
        </div>
        <div className="card-soft p-4">
          <p className="stat-value">{total.nonEstimees}</p>
          <p className="stat-label mt-1">Tâches sans estimation</p>
        </div>
      </div>

      {total.nonEstimees > 0 ? (
        <p className="text-sm text-muted-foreground">
          {total.nonEstimees} tâche{total.nonEstimees > 1 ? "s" : ""} sans charge estimée
          {total.nonEstimees > 1 ? " ne sont pas comptées" : " n'est pas comptée"} ci-dessous. Le
          plan est donc optimiste.
        </p>
      ) : null}

      {hors.enRetard > 0 || hors.sansDate > 0 ? (
        <p className="text-sm text-muted-foreground">
          {[
            hors.enRetard > 0
              ? `${hors.enRetard} tâche${hors.enRetard > 1 ? "s" : ""} en retard, comptée${hors.enRetard > 1 ? "s" : ""} sur cette semaine`
              : null,
            hors.sansDate > 0
              ? `${hors.sansDate} tâche${hors.sansDate > 1 ? "s" : ""} sans échéance, non placée${hors.sansDate > 1 ? "s" : ""}`
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          .
        </p>
      ) : null}

      {nonAttribue > 0 ? (
        <p className="text-sm text-muted-foreground">
          Dont {heures(nonAttribue)} de travail attribué à personne : à répartir entre les membres.
        </p>
      ) : null}

      {enCours ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : (
        <ul className="space-y-2">
          {semaines.map((s) => {
            const occupe = s.heuresRdv + s.heuresTaches;
            const taux = capacite > 0 ? occupe / capacite : 0;
            const reste = capacite - occupe;
            // Trois paliers : confortable, tendu, dépassé. Le seuil à 85 %
            // laisse la marge que consomment les imprévus.
            const ton =
              taux > 1 ? "text-destructive" : taux >= 0.85 ? "text-warning" : "text-success";

            return (
              <li key={s.debut.toISOString()} className="card-soft p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold first-letter:uppercase">
                    {format(s.debut, "'semaine du' d MMMM", { locale: fr })}
                  </p>
                  <p className={`text-sm font-semibold tabular-nums ${ton}`}>
                    {heures(occupe)} / {capacite} h
                    {reste < 0 ? (
                      <span className="ml-2 inline-flex items-center gap-1">
                        <TriangleAlert className="size-3.5" />
                        {heures(-reste)} de trop
                      </span>
                    ) : null}
                  </p>
                </div>

                {/* Deux séries : la paire de teintes est celle validée pour la
                    lisibilité en vision des couleurs déficiente. */}
                <div className="mt-2.5 flex h-2.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="bg-graph-rdv"
                    style={{ width: `${Math.min(100, (s.heuresRdv / capacite) * 100)}%` }}
                  />
                  <div
                    className="bg-graph-tache"
                    style={{ width: `${Math.min(100, (s.heuresTaches / capacite) * 100)}%` }}
                  />
                </div>

                <p className="mt-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-graph-rdv" />
                    {heures(s.heuresRdv)} de rendez-vous
                  </span>
                  <span className="mx-2">·</span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-graph-tache" />
                    {heures(s.heuresTaches)} de tâches
                  </span>
                  {s.nonEstimees > 0 ? (
                    <>
                      <span className="mx-2">·</span>
                      {s.nonEstimees} non estimée{s.nonEstimees > 1 ? "s" : ""}
                    </>
                  ) : null}
                </p>

                {/* Sur quoi part la semaine. « 12 h de tâches » ne dit pas
                    grand-chose ; « 8 h sur Atelier Marchand » se décide. */}
                <RepartitionProjets semaine={s} projets={projets} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Détail de la charge d'une semaine, projet par projet. */
function RepartitionProjets({ semaine, projets }: { semaine: Semaine; projets: Project[] }) {
  // On ne détaille qu'à partir de deux postes : une seule ligne répéterait le
  // total déjà affiché juste au-dessus.
  const lignes = [...semaine.parProjet.entries()]
    .filter(([, h]) => h >= 0.25)
    .sort((a, b) => b[1] - a[1]);
  if (lignes.length < 2) return null;

  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {lignes.map(([id, h]) => {
        const projet = id ? projets.find((p) => p.id === id) : undefined;
        const teinte = projet ? projectColor(projet.color) : null;
        return (
          <li key={id ?? "hors-projet"} className="inline-flex items-center gap-1.5">
            <span
              className={`size-2 rounded-full ${teinte ? teinte.dot : "bg-muted-foreground/40"}`}
            />
            <span className="text-muted-foreground">{projet ? projet.name : "Hors projet"}</span>
            <span className="font-medium tabular-nums">{heures(h)}</span>
          </li>
        );
      })}
    </ul>
  );
}
