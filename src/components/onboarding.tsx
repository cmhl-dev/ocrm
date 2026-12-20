/**
 * Premiers pas — le guide de démarrage.
 *
 * Parti pris : pas de carrousel de bienvenue ni de visite guidée. Un nouvel
 * inscrit arrive sur une application vide juste après avoir vu une
 * démonstration pleine ; ce qui lui manque, ce ne sont pas des explications,
 * c'est *ses* données.
 *
 * Chaque étape est donc un geste réel qui laisse quelque chose derrière lui, et
 * elle se coche d'elle-même dès que la donnée existe — y compris si
 * l'utilisateur l'a créée ailleurs dans l'application. Rien à valider, rien à
 * cocher à la main.
 *
 * L'ordre suit l'effort croissant, pas l'importance : dix secondes pour la
 * capacité, une minute pour un projet. Une première case cochée vite vaut
 * mieux qu'un guide qu'on abandonne à la première étape.
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Gauge, ListTodo, PartyPopper, Sparkles, UserPlus, Wand2, X } from "lucide-react";

import { ContactDialog } from "@/components/contact-dialog";
import { ProjectDialog } from "@/components/project-dialog";
import { TaskDialog } from "@/components/task-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  projectsApi,
  tasksApi,
  useContacts,
  useProjects,
  useTasks,
  useUpdateProfile,
} from "@/lib/data";
import { capaciteDejaChoisie, demarrageMasque, masquerDemarrage } from "@/lib/demarrage";
import { format } from "date-fns";
import { aujourdhui } from "@/lib/projets";
import { CAPACITE_PAR_DEFAUT, type Profile } from "@/lib/solo";
import { useDroits } from "@/lib/espace";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { notifySuccess, notifyError, notifyInfo, notifyValidation } from "@/lib/notify";

/** Le squelette proposé à qui préfère partir de quelque chose. */
const PROJET_EXEMPLE = {
  nom: "Mon premier projet",
  taches: [
    { titre: "Cadrer le besoin avec le client", minutes: 60, dans: 2 },
    { titre: "Rédiger la proposition", minutes: 120, dans: 5 },
    { titre: "Livrer et relancer", minutes: 90, dans: 12 },
  ],
} as const;

type Etape = {
  id: string;
  titre: string;
  detail: string;
  icone: typeof UserPlus;
  fait: boolean;
  action: () => void;
  libelle: string;
};

export function Demarrage({ profile }: { profile: Profile | null | undefined }) {
  const { data: contacts = [] } = useContacts();
  const { data: projets = [], isPending: projetsEnAttente } = useProjects();
  const { data: taches = [] } = useTasks();
  const { estEquipe } = useDroits();
  const { user } = useAuth();
  const majProfil = useUpdateProfile();
  const creerProjet = projectsApi.useCreate();
  const creerTache = tasksApi.useCreate();

  const [masque, setMasque] = useState(demarrageMasque);
  const [contactOuvert, setContactOuvert] = useState(false);
  const [projetOuvert, setProjetOuvert] = useState(false);
  const [tacheOuverte, setTacheOuverte] = useState(false);
  const [capacite, setCapacite] = useState("");
  const [amorceEnCours, setAmorceEnCours] = useState(false);

  // La capacité par défaut vaut 35 h. Tant que l'utilisateur ne l'a pas
  // réglée ou confirmée, on considère l'étape à faire : c'est le seul réglage
  // dont dépend le plan de charge, et une valeur héritée n'est pas choisie.
  const capaciteChoisie =
    profile != null &&
    (profile.weekly_capacity_hours !== CAPACITE_PAR_DEFAUT || capaciteDejaChoisie());

  const etapes: Etape[] = [
    {
      id: "capacite",
      titre: "Indiquez votre capacité hebdomadaire",
      detail: "Dix secondes, et le plan de charge devient utilisable.",
      icone: Gauge,
      fait: capaciteChoisie,
      action: () => {},
      libelle: "Régler",
    },
    {
      id: "tache",
      titre: "Notez une tâche",
      detail: "Un titre, une échéance. Le reste est facultatif.",
      icone: ListTodo,
      fait: taches.length > 0,
      action: () => setTacheOuverte(true),
      libelle: "Noter",
    },
    {
      id: "contact",
      titre: "Ajoutez votre premier contact",
      detail: "Un client, un prospect, un fournisseur.",
      icone: UserPlus,
      fait: contacts.length > 0,
      action: () => setContactOuvert(true),
      libelle: "Ajouter",
    },
    {
      id: "projet",
      titre: "Créez un projet",
      detail: "Il rassemblera ses tâches, ses rendez-vous et son budget.",
      icone: Sparkles,
      fait: projets.length > 0,
      action: () => setProjetOuvert(true),
      libelle: "Créer",
    },
  ];

  const faites = etapes.filter((e) => e.fait).length;
  const termine = faites === etapes.length;

  /**
   * Un guide qui s'évapore en silence laisse l'utilisateur sans confirmation.
   * On distingue donc « déjà terminé à l'arrivée » — auquel cas on n'affiche
   * rien — de « terminé sous ses yeux », qui mérite un mot.
   */
  const etaitIncomplet = useRef(false);
  const [feteVue, setFeteVue] = useState(false);
  // Avant l'arrivée des données, tout paraît « à faire » : en tenir compte
  // affichait le guide, puis les félicitations, à chaque ouverture.
  const pret = profile != null && !projetsEnAttente;
  useEffect(() => {
    if (pret && !termine) etaitIncomplet.current = true;
  }, [pret, termine]);

  if (masque || !pret) return null;

  // Toujours à la même place, guide terminé ou non : la première tâche d'un
  // collègue peut finir le guide pendant qu'on écrit la sienne, et le dialogue
  // ne doit pas se refermer sur la saisie.
  const dialogues = (
    <>
      <ContactDialog open={contactOuvert} onOpenChange={setContactOuvert} />
      <ProjectDialog open={projetOuvert} onOpenChange={setProjetOuvert} />
      <TaskDialog open={tacheOuverte} onOpenChange={setTacheOuverte} />
    </>
  );

  if (termine) {
    const fete = etaitIncomplet.current && !feteVue;
    return (
      <>
        {fete ? (
          <section className="card-soft mt-6 flex flex-wrap items-center gap-4 p-5 md:p-6">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
              <PartyPopper className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Votre espace est prêt</p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Le{" "}
                <Link to="/plan-de-charge" className="underline underline-offset-2">
                  plan de charge
                </Link>{" "}
                vous dira désormais si vos échéances tiennent.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setFeteVue(true)}>
              Terminer
            </Button>
          </section>
        ) : null}
        {dialogues}
      </>
    );
  }

  const enregistrerCapacite = () => {
    // Champ laissé vide : on confirme la valeur suggérée, celle qui est affichée.
    const h = Number((capacite.trim() || String(CAPACITE_PAR_DEFAUT)).replace(",", "."));
    if (!Number.isFinite(h) || h < 1 || h > 90) {
      notifyValidation("Indiquez un nombre d'heures entre 1 et 90.");
      return;
    }
    majProfil.mutate({ weekly_capacity_hours: Math.round(h) } as never, {
      onSuccess: () => notifySuccess("Capacité enregistrée"),
      onError: (err) =>
        notifyError("Enregistrement impossible", { description: (err as Error).message }),
    });
  };

  /**
   * Crée un squelette de projet avec trois tâches échelonnées.
   *
   * On génère une structure, jamais des personnes : inventer un faux client
   * dans un vrai carnet d'adresses créerait une donnée qu'il faudrait repérer
   * puis effacer. L'étape « contact » reste donc à la charge de l'utilisateur.
   */
  const amorcer = async () => {
    setAmorceEnCours(true);
    try {
      const debut = aujourdhui();
      const projet = await creerProjet.mutateAsync({
        name: PROJET_EXEMPLE.nom,
        description: "Exemple créé au démarrage. Renommez-le ou supprimez-le librement.",
        status: "en_cours",
        color: 0,
        starts_on: debut,
      });
      for (const t of PROJET_EXEMPLE.taches) {
        const echeance = new Date();
        echeance.setDate(echeance.getDate() + t.dans);
        await creerTache.mutateAsync({
          title: t.titre,
          due_date: format(echeance, "yyyy-MM-dd"),
          project_id: projet.id,
          estimated_minutes: t.minutes,
          priority: "moyenne",
          status: "a_faire",
          // En équipe, une tâche sans responsable n'apparaît pas dans « Mes tâches ».
          ...(estEquipe ? { assigned_to: user?.id ?? null } : {}),
        } as never);
      }
      notifySuccess("Projet d'exemple créé", {
        description: "Renommez-le ou supprimez-le, il est à vous.",
      });
    } catch (err) {
      notifyError("Création impossible", { description: (err as Error).message });
    } finally {
      setAmorceEnCours(false);
    }
  };

  const rienEncore = contacts.length === 0 && projets.length === 0 && taches.length === 0;

  return (
    <>
      <section className="card-soft mt-6 overflow-hidden p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold tracking-[-0.02em]">Premiers pas</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Quatre gestes pour que l'application vous serve vraiment.
            </p>
          </div>
          <button
            onClick={() => {
              setMasque(true);
              masquerDemarrage(true);
              notifyInfo("Guide masqué", {
                description: "Vous pouvez le rouvrir depuis votre profil.",
              });
            }}
            aria-label="Masquer les premiers pas"
            className="-mr-1 -mt-1 shrink-0 rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <div
            role="progressbar"
            aria-valuenow={faites}
            aria-valuemin={0}
            aria-valuemax={etapes.length}
            aria-label="Progression du démarrage"
            className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
          >
            <div
              className="gradient-accent h-full transition-[width] duration-500"
              style={{ width: `${(faites / etapes.length) * 100}%` }}
            />
          </div>
          <span className="shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">
            {faites} / {etapes.length}
          </span>
        </div>

        <ul className="mt-4 space-y-2">
          {etapes.map((e) => (
            <li
              key={e.id}
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-2xl p-3 transition-colors",
                e.fait ? "bg-success/8" : "bg-muted/40",
              )}
            >
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full",
                  e.fait ? "bg-success text-success-foreground" : "bg-background text-primary",
                )}
              >
                {e.fait ? <Check className="size-4" /> : <e.icone className="size-4" />}
              </span>

              <div className="min-w-0 flex-1">
                <p className={cn("text-sm font-medium", e.fait && "text-muted-foreground")}>
                  {e.titre}
                </p>
                {!e.fait ? <p className="text-xs text-muted-foreground">{e.detail}</p> : null}
              </div>

              {e.fait ? null : e.id === "capacite" ? (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button size="sm" variant="outline">
                      {e.libelle}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-64 space-y-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="demarrage-capacite">Heures par semaine</Label>
                      <Input
                        id="demarrage-capacite"
                        inputMode="numeric"
                        placeholder={String(CAPACITE_PAR_DEFAUT)}
                        value={capacite}
                        onChange={(ev) => setCapacite(ev.target.value)}
                      />
                      <p className="text-xs text-muted-foreground">
                        Le temps réellement disponible, hors administratif et imprévus.
                      </p>
                    </div>
                    <Button size="sm" className="w-full" onClick={enregistrerCapacite}>
                      Enregistrer
                    </Button>
                  </PopoverContent>
                </Popover>
              ) : (
                <Button size="sm" variant="outline" onClick={e.action}>
                  {e.libelle}
                </Button>
              )}
            </li>
          ))}
        </ul>

        {/* Le raccourci n'a de sens que sur un espace encore vierge : proposé à
          quelqu'un qui a déjà commencé, il ajouterait du désordre. */}
        {rienEncore ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-border p-3">
            <p className="min-w-0 flex-1 text-xs text-muted-foreground">
              Vous préférez voir l'application remplie ? On vous crée un projet d'exemple avec trois
              tâches — modifiable et supprimable.
            </p>
            <Button
              size="sm"
              variant="outline"
              disabled={amorceEnCours}
              onClick={() => void amorcer()}
            >
              <Wand2 className="mr-1.5 size-4" />
              {amorceEnCours ? "Création…" : "Partir d'un exemple"}
            </Button>
          </div>
        ) : null}

        <p className="mt-4 text-xs text-muted-foreground">
          Vous préférez explorer d'abord ?{" "}
          <Link to="/demo" className="underline underline-offset-2 hover:text-foreground">
            La démonstration
          </Link>{" "}
          montre l'application remplie, sans toucher à votre compte.
        </p>
      </section>
      {dialogues}
    </>
  );
}
