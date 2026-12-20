import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { FolderKanban, ListFilter, Plus, Search, TriangleAlert, X } from "lucide-react";

import { PageHeader } from "@/components/app-shell";
import { EmptyState } from "@/components/empty-state";
import { ProjectDialog } from "@/components/project-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useContacts, useProjects, useTasks, useTransactions } from "@/lib/data";
import { formatHeures } from "@/lib/agenda";
import { useDroits } from "@/lib/espace";
import {
  PROJECT_STATUSES,
  aujourdhui,
  avancement,
  bilan,
  operationsDe,
  ordreProjets,
  projectColor,
  projectStatusMeta,
  tachesDe,
} from "@/lib/projets";
import { chercheur } from "@/lib/recherche";
import { contactName, formatMoney, type Contact } from "@/lib/solo";

export const Route = createFileRoute("/_authenticated/projets/")({
  head: () => ({
    meta: [
      { title: "Projets — OCRM" },
      {
        name: "description",
        content: "Vos projets : avancement, échéances et budget, en un seul endroit.",
      },
      { property: "og:title", content: "Projets — OCRM" },
      { property: "og:description", content: "Suivez l'avancement et le budget de vos projets." },
    ],
  }),
  component: ProjetsPage,
});

function ProjetsPage() {
  const { data: projets, isLoading } = useProjects();
  const { data: taches = [] } = useTasks();
  const { data: operations = [] } = useTransactions();
  const { peutModifier, voitFinances } = useDroits();
  const { data: contacts = [] } = useContacts();

  const [recherche, setRecherche] = useState("");
  const [statuts, setStatuts] = useState<string[]>([]);
  const [ouvreEditeur, setOuvreEditeur] = useState(false);

  const parContact = useMemo(
    () => new Map<string, Contact>(contacts.map((c) => [c.id, c])),
    [contacts],
  );
  const ref = aujourdhui();

  const liste = useMemo(() => {
    const trouve = chercheur(recherche);
    return [...(projets ?? [])].sort(ordreProjets).filter((p) => {
      if (statuts.length > 0 && !statuts.includes(p.status)) return false;
      const client = p.contact_id ? parContact.get(p.contact_id) : undefined;
      return trouve([p.name, p.description, client ? contactName(client) : null]);
    });
  }, [projets, recherche, statuts, parContact]);

  // Les projets actifs seuls comptent : un projet terminé n'est plus une
  // charge, et un projet abandonné fausserait le reste à faire.
  const totaux = useMemo(() => {
    let heures = 0;
    let enRetard = 0;
    let aEncaisser = 0;
    for (const p of projets ?? []) {
      if (p.status !== "en_cours") continue;
      const a = avancement(tachesDe(taches, p.id));
      heures += a.minutesRestantes / 60;
      if (p.due_on && p.due_on < ref) enRetard += 1;
      aEncaisser += bilan(operationsDe(operations, p.id), p.budget_ht).reste;
    }
    return { heures, enRetard, aEncaisser };
  }, [projets, taches, operations, ref]);

  const bascule = (v: string) =>
    setStatuts((l) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projets"
        description="Ce sur quoi vous travaillez, où ça en est, ce que ça rapporte."
        action={
          peutModifier ? (
            <Button onClick={() => setOuvreEditeur(true)}>
              <Plus className="mr-1.5 size-4" />
              Nouveau projet
            </Button>
          ) : null
        }
      />

      <div className={`grid gap-3 ${voitFinances ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        <div className="card-soft @container p-4">
          <p className="stat-value-carte">{formatHeures(totaux.heures)}</p>
          <p className="stat-label mt-1">Reste à faire</p>
        </div>
        <div className="card-soft @container p-4">
          <p className={`stat-value-carte ${totaux.enRetard > 0 ? "text-destructive" : ""}`}>
            {totaux.enRetard}
          </p>
          <p className="stat-label mt-1">Projet{totaux.enRetard > 1 ? "s" : ""} en retard</p>
        </div>
        {voitFinances && (
          <div className="card-soft @container p-4">
            <p className="stat-value-carte">{formatMoney(totaux.aEncaisser)}</p>
            <p className="stat-label mt-1">Reste à encaisser</p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Nom du projet, client…"
            className="pl-9"
            aria-label="Rechercher un projet"
          />
        </div>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline">
              <ListFilter className="mr-1.5 size-4" />
              Filtrer
              {statuts.length > 0 ? <Badge className="ml-2 px-1.5">{statuts.length}</Badge> : null}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-56">
            <p className="stat-label mb-1.5">Statut</p>
            <div className="flex flex-wrap gap-1.5">
              {PROJECT_STATUSES.map((s) => (
                <Button
                  key={s.value}
                  size="sm"
                  variant={statuts.includes(s.value) ? "default" : "outline"}
                  onClick={() => bascule(s.value)}
                >
                  {s.label}
                </Button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {statuts.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {statuts.map((v) => (
            <button
              key={v}
              onClick={() => bascule(v)}
              className="inline-flex items-center gap-1 rounded-full bg-secondary/70 px-3 py-1 text-xs font-medium hover:bg-secondary"
            >
              {projectStatusMeta(v).label}
              <X className="size-3" />
            </button>
          ))}
        </div>
      ) : null}

      {isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : liste.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={projets?.length ? "Aucun projet ne correspond" : "Aucun projet pour l'instant"}
          description={
            projets?.length
              ? "Modifiez la recherche ou les filtres."
              : "Créez un projet pour rassembler ses tâches, ses rendez-vous et son budget."
          }
        >
          {projets?.length || !peutModifier ? null : (
            <Button onClick={() => setOuvreEditeur(true)}>
              <Plus className="mr-1.5 size-4" />
              Nouveau projet
            </Button>
          )}
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {liste.map((p) => {
            const teinte = projectColor(p.color);
            const meta = projectStatusMeta(p.status);
            const client = p.contact_id ? parContact.get(p.contact_id) : undefined;
            const a = avancement(tachesDe(taches, p.id));
            const b = bilan(operationsDe(operations, p.id), p.budget_ht);
            const retard = p.due_on && p.status === "en_cours" && p.due_on < ref;
            const jours = p.due_on
              ? differenceInCalendarDays(parseISO(p.due_on), parseISO(ref))
              : null;

            return (
              <li key={p.id}>
                <Link
                  to="/projets/$id"
                  params={{ id: p.id }}
                  className="card-soft block h-full p-4 transition-colors hover:bg-muted/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${teinte.dot}`} />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{p.name}</p>
                        <p className="truncate text-sm text-muted-foreground">
                          {client ? contactName(client) : "Sans client"}
                        </p>
                      </div>
                    </div>
                    <Badge className={meta.class}>{meta.label}</Badge>
                  </div>

                  {/* Avancement en tâches : la mesure la plus honnête dont on
                      dispose sans pointage du temps réel. */}
                  <div className="mt-4">
                    <div className="flex items-baseline justify-between text-xs text-muted-foreground">
                      <span>
                        {a.faites} / {a.total} tâche{a.total > 1 ? "s" : ""}
                      </span>
                      <span className="tabular-nums">{Math.round(a.part * 100)} %</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className={teinte.dot}
                        style={{ width: `${Math.round(a.part * 100)}%`, height: "100%" }}
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    {p.due_on ? (
                      <span
                        className={retard ? "inline-flex items-center gap-1 text-destructive" : ""}
                      >
                        {retard ? <TriangleAlert className="size-3.5" /> : null}
                        {retard
                          ? `en retard de ${Math.abs(jours ?? 0)} j`
                          : `échéance ${format(parseISO(p.due_on), "d MMM", { locale: fr })}`}
                      </span>
                    ) : (
                      <span>sans échéance</span>
                    )}
                    {a.minutesRestantes > 0 ? (
                      <span>{formatHeures(a.minutesRestantes / 60)} restantes</span>
                    ) : null}
                    {voitFinances && p.budget_ht != null ? (
                      <span className="tabular-nums">
                        {formatMoney(b.encaisse)} / {formatMoney(p.budget_ht)}
                      </span>
                    ) : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <ProjectDialog open={ouvreEditeur} onOpenChange={setOuvreEditeur} />
    </div>
  );
}
