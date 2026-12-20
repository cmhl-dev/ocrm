import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import {
  animate,
  createAnimatable,
  createScope,
  createTimeline,
  onScroll,
  stagger,
  svg,
  utils,
} from "animejs";
import type { Scope } from "animejs";
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckSquare,
  Flag,
  LayoutDashboard,
  Plus,
  ShieldCheck,
  TrendingUp,
  Users,
  Wallet,
  Zap,
} from "lucide-react";

import { ARCS_LOGO, BetaBadge, LogoTile, Wordmark } from "@/components/brand";
import { prefersReducedMotion, useIsomorphicLayoutEffect } from "@/lib/motion";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "OCRM — le pilotage des indépendants" },
      {
        name: "description",
        content:
          "OCRM réunit agenda, contacts, tâches et finances dans un espace unique pour freelances et auto-entrepreneurs.",
      },
      { property: "og:title", content: "OCRM — le pilotage des indépendants" },
      {
        property: "og:description",
        content:
          "Agenda, mini-CRM, tâches et trésorerie : pilotez votre activité d'un seul endroit.",
      },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: FAQ.map((item) => ({
            "@type": "Question",
            name: item.question,
            acceptedAnswer: { "@type": "Answer", text: item.reponse },
          })),
        }),
      },
    ],
  }),
  component: Landing,
});

const TITRE = ["Voyez", "clair", "dans", "votre", "activité."];

/** Le détail des modules, présenté module par module. */
const FONCTIONNALITES = [
  {
    icon: LayoutDashboard,
    titre: "Tableau de bord",
    texte:
      "Une synthèse ouverte dès la connexion : le prochain rendez-vous, les tâches en retard, celles de la semaine et l'encaissé du mois.",
    points: [
      "Salutation et date du jour",
      "Agenda du jour et tâches prioritaires",
      "Actions rapides : contact, tâche, événement",
    ],
  },
  {
    icon: CalendarDays,
    titre: "Agenda",
    texte:
      "Trois vues pour la même semaine : mois en grille, semaine en tranches horaires, ou simple liste chronologique.",
    points: [
      "Types Client, Administratif, Perso, Autre",
      "Une couleur par type, chevauchements visibles",
      "Lieu, horaires et contact rattaché",
    ],
  },
  {
    icon: Users,
    titre: "Contacts",
    texte:
      "Un mini-CRM sans la lourdeur d'un CRM : la fiche d'un client rassemble ses coordonnées, ses notes et tout son historique.",
    points: [
      "Catégories Client, Prospect, Partenaire, Autre",
      "Étiquettes libres et recherche instantanée",
      "Vue cartes ou tableau triable",
    ],
  },
  {
    icon: CheckSquare,
    titre: "Tâches",
    texte:
      "Liste ou kanban, au choix. Le déplacement d'une carte d'une colonne à l'autre suffit à changer son statut.",
    points: [
      "À faire, En cours, Terminée",
      "Priorités basse, moyenne, haute",
      "Filtres retard, aujourd'hui, cette semaine",
    ],
  },
  {
    icon: Wallet,
    titre: "Finances",
    texte:
      "Chaque somme reçue ou payée s'enregistre en quelques secondes, catégorisée et rattachée au bon client.",
    points: ["Encaissements et dépenses par catégorie", "Solde du mois et tendance"],
  },
  {
    icon: TrendingUp,
    titre: "Projets et plan de charge",
    texte:
      "Les missions au long cours ont leur page : avancement, tâches liées, budget consommé et charge à venir.",
    points: [
      "Un projet, ses tâches et ses montants",
      "Plan de charge sur les semaines à venir",
      "Mode clair, mode sombre, installation mobile",
    ],
  },
];

/** Les questions qui reviennent le plus souvent avant de créer un compte. */
const FAQ = [
  {
    question: "Comment OCRM organise-t-il ma journée ?",
    reponse:
      "Le tableau de bord réunit, dès la connexion, le prochain rendez-vous, les tâches en retard et celles de la semaine. Rien à configurer : la synthèse se construit à partir de votre agenda et de vos tâches.",
  },
  {
    question: "Puis-je voir mon agenda autrement qu'en grille mensuelle ?",
    reponse:
      "Oui. Trois vues cohabitent : mois, semaine en tranches horaires et liste chronologique. Chaque événement porte un type — Client, Administratif, Perso, Autre — traduit par une couleur, ce qui rend les chevauchements visibles avant que vous n'acceptiez un créneau.",
  },
  {
    question: "Les contacts sont-ils un vrai CRM ?",
    reponse:
      "C'est un mini-CRM pensé pour une personne seule. Chaque fiche regroupe les coordonnées, la catégorie, des étiquettes libres, des notes et l'historique des tâches et rendez-vous liés. La liste s'affiche en cartes ou en tableau triable, avec recherche et filtres par catégorie ou par étiquette.",
  },
  {
    question: "Comment relier une tâche à un client ou à un projet ?",
    reponse:
      "À la création d'une tâche, vous choisissez le contact et le projet concernés. La tâche apparaît alors sur la fiche du contact et sur la page du projet, sans double saisie.",
  },
  {
    question: "Que se passe-t-il quand une échéance est dépassée ?",
    reponse:
      "La tâche passe en retard : son échéance s'affiche en rouge, elle remonte dans les tâches prioritaires du tableau de bord et le filtre « Retard » la regroupe avec les autres.",
  },
  {
    question: "Mes données sont-elles privées ?",
    reponse:
      "Chaque compte ne voit que ses propres données : l'isolement est appliqué par la base elle-même, pas seulement par l'interface. Vous pouvez supprimer votre compte et l'ensemble de vos données à tout moment depuis la page Profil.",
  },
  {
    question: "Puis-je essayer sans créer de compte ?",
    reponse:
      "Oui. La démonstration ouvre un espace rempli de données fictives, sans inscription ni carte bancaire. Rien n'est enregistré : tout vit dans votre onglet.",
  },
];

/**
 * Le rail du parcours.
 *
 * Une onde qui descend en recoupant l'axe central (x = 50) à 10 %, 30 %, 50 %,
 * 70 % et 90 % de sa hauteur — c'est-à-dire au milieu de chacune des cinq
 * rangées de la grille, qui sont de hauteur égale. Les jalons se posent donc
 * sur le tracé sans qu'aucune position n'ait à être calculée.
 *
 * Chaque cubique va d'un extrémum à l'autre en passant par un croisement à son
 * milieu exact ; comme elles sont toutes congruentes, la fraction de longueur
 * parcourue à chaque croisement vaut aussi 10 %, 30 %… Le tracé et les jalons
 * partagent ainsi la même échelle sur la ligne de temps.
 */
const CHEMIN =
  "M24 0C24 100 76 100 76 200C76 300 24 300 24 400C24 500 76 500 76 600C76 700 24 700 24 800C24 900 76 900 76 1000";

/** Position d'un croisement sur la ligne de temps du parcours (durée 1000). */
const croisement = (i: number) => 100 + 200 * i;

const ETAPES = [
  {
    icon: LayoutDashboard,
    moment: "Au réveil",
    titre: "Vous ouvrez la journée",
    texte:
      "Le prochain rendez-vous, ce qui a pris du retard, ce qui est rentré ce mois-ci. Tout tient sur un écran.",
  },
  {
    icon: CalendarDays,
    moment: "Le matin",
    titre: "Vous calez vos rendez-vous",
    texte:
      "Mois, semaine en grille horaire ou liste. Les chevauchements se voient avant que vous ne disiez oui.",
  },
  {
    icon: Users,
    moment: "Entre deux",
    titre: "Vous gardez le lien",
    texte:
      "Clients, prospects, fournisseurs : chacun avec ses étiquettes, ses notes et son historique.",
  },
  {
    icon: CheckSquare,
    moment: "L'après-midi",
    titre: "Vous avancez",
    texte:
      "Liste ou kanban réordonnable. Ce qui est en attente ne disparaît plus au fond d'un carnet.",
  },
  {
    icon: Wallet,
    moment: "Le soir",
    titre: "Vous savez où vous en êtes",
    texte: "Encaissé, dépensé, solde du mois. Prêt à exporter quand le comptable le demande.",
  },
];

/** Les sept jours du mini-graphique de l'aperçu : initiale et hauteur en %. */
const BARRES = [
  { jour: "L", h: 42 },
  { jour: "M", h: 68 },
  { jour: "M", h: 30 },
  { jour: "J", h: 84 },
  { jour: "V", h: 55 },
  { jour: "S", h: 22 },
  { jour: "D", h: 12 },
];

/**
 * Règle une propriété d'un objet `createAnimatable`.
 *
 * Ces objets exposent leurs propriétés via une signature d'index : on y accède
 * par clé, et l'appel reste conditionnel si la propriété n'a pas été déclarée.
 */
const reglerAnimable = (
  animable: ReturnType<typeof createAnimatable>,
  propriete: string,
  valeur: number,
) => {
  const setter = animable[propriete];
  if (typeof setter === "function") setter(valeur);
};

/**
 * Suit le pointeur au-dessus d'un élément et renvoie sa position relative au
 * centre, entre -1 et 1 sur chaque axe. Renvoie le détachement de l'écouteur.
 */
const suivrePointeur = (
  zone: HTMLElement,
  surDeplacement: (x: number, y: number) => void,
  surSortie: () => void,
) => {
  const bouger = (e: PointerEvent) => {
    const r = zone.getBoundingClientRect();
    surDeplacement(
      (e.clientX - (r.left + r.width / 2)) / (r.width / 2),
      (e.clientY - (r.top + r.height / 2)) / (r.height / 2),
    );
  };
  zone.addEventListener("pointermove", bouger);
  zone.addEventListener("pointerleave", surSortie);
  return () => {
    zone.removeEventListener("pointermove", bouger);
    zone.removeEventListener("pointerleave", surSortie);
  };
};

/** Anneau de progression autour du logo, en unités du viewBox de son SVG. */
const RAYON_ANNEAU = 24;
const TOUR_ANNEAU = 2 * Math.PI * RAYON_ANNEAU;

// `Intl` sépare avec une espace fine insécable avant l'unité et une espace
// insécable pour les milliers : on uniformise sur l'insécable simple.
const euros = (v: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })
    .format(v)
    .replace(/[\u202f\u00a0]/gu, "\u00a0");

function Landing() {
  const racine = useRef<HTMLDivElement>(null);
  const portee = useRef<Scope | null>(null);
  const cta = useRef<HTMLAnchorElement>(null);

  // Repères de défilement : le voile de l'en-tête et l'anneau qui se referme
  // autour du logo. Ce sont des retours directs au geste de l'utilisateur, pas
  // de l'animation autonome — ils restent donc actifs en mouvement réduit.
  useEffect(() => {
    const el = racine.current;
    if (!el) return;
    const voile = el.querySelector<HTMLElement>(".js-voile");
    const anneau = el.querySelector<SVGCircleElement>(".js-anneau");

    const majDefilement = () => {
      const y = window.scrollY;
      if (voile) voile.style.opacity = y > 24 ? "1" : "0";
      if (anneau) {
        const course = document.documentElement.scrollHeight - window.innerHeight;
        const part = course > 0 ? Math.min(1, Math.max(0, y / course)) : 0;
        anneau.style.strokeDashoffset = String(TOUR_ANNEAU * (1 - part));
      }
    };

    majDefilement();
    window.addEventListener("scroll", majDefilement, { passive: true });
    window.addEventListener("resize", majDefilement);
    return () => {
      window.removeEventListener("scroll", majDefilement);
      window.removeEventListener("resize", majDefilement);
    };
  }, []);

  useIsomorphicLayoutEffect(() => {
    // Sans JavaScript ou en mouvement réduit, la page reste telle qu'elle a été
    // rendue par le serveur : lisible, complète, simplement immobile.
    if (!racine.current || prefersReducedMotion()) return;

    portee.current = createScope({ root: racine.current }).add(() => {
      /* — Ambiance : halos qui dérivent lentement en fond — */
      animate(".js-orbe", {
        translateX: () => utils.random(-70, 70),
        translateY: () => utils.random(-50, 50),
        scale: () => utils.random(0.9, 1.15),
        duration: 16000,
        delay: stagger(1400),
        loop: true,
        alternate: true,
        ease: "inOutSine",
      });

      /* — Le symbole se dessine trait par trait — */
      animate(svg.createDrawable(".js-trait"), {
        draw: ["0 0", "0 1"],
        duration: 900,
        delay: stagger(130, { start: 150 }),
        ease: "inOut(3)",
      });

      /* — Le titre se relève mot à mot, chacun depuis l'arrière — */
      utils.set(".js-mot", { opacity: 0, y: "0.5em", rotateX: -65, filter: "blur(10px)" });
      animate(".js-mot", {
        opacity: 1,
        y: "0em",
        rotateX: 0,
        filter: "blur(0px)",
        duration: 1000,
        delay: stagger(85, { start: 250 }),
        ease: "out(3)",
      });

      /* — Le symbole du dernier bloc tourne lentement sur lui-même — */
      animate(".js-logo3d", {
        rotateY: [-28, 28],
        rotateX: [10, -8],
        duration: 7000,
        loop: true,
        alternate: true,
        ease: "inOutSine",
      });

      /* — Le reste du bloc d'accroche suit — */
      utils.set(".js-monte", { opacity: 0, y: 26 });
      animate(".js-monte", {
        opacity: 1,
        y: 0,
        duration: 750,
        delay: stagger(90, { start: 600 }),
        ease: "out(3)",
      });

      // Les effets qui suivent le curseur n'ont pas de sens au doigt : sur
      // écran tactile il n'y a pas de survol, seulement des appuis.
      if (!window.matchMedia("(pointer: fine)").matches) return undefined;

      const detachements: Array<() => void> = [];

      /* — Aimant sous le bouton principal — */
      if (cta.current) {
        const bouton = cta.current;
        const aimant = createAnimatable(bouton, { x: 350, y: 350 });
        detachements.push(
          suivrePointeur(
            bouton,
            (x, y) => {
              const r = bouton.getBoundingClientRect();
              reglerAnimable(aimant, "x", x * (r.width / 2) * 0.28);
              reglerAnimable(aimant, "y", y * (r.height / 2) * 0.36);
            },
            () => {
              reglerAnimable(aimant, "x", 0);
              reglerAnimable(aimant, "y", 0);
            },
          ),
        );
      }

      /* — L'aperçu s'incline vers le curseur, comme un objet posé — */
      const scene = racine.current?.querySelector<HTMLElement>(".js-apercu");
      const incline = racine.current?.querySelector<HTMLElement>(".js-incline");
      if (scene && incline) {
        const pivot = createAnimatable(incline, { rotateX: 700, rotateY: 700 });
        detachements.push(
          suivrePointeur(
            scene,
            (x, y) => {
              reglerAnimable(pivot, "rotateY", x * 9);
              reglerAnimable(pivot, "rotateX", -y * 6);
            },
            () => {
              reglerAnimable(pivot, "rotateY", 0);
              reglerAnimable(pivot, "rotateX", 0);
            },
          ),
        );
      }

      // Le nettoyage est rattaché à la portée : la révoquer le déclenche.
      return () => {
        for (const detacher of detachements) detacher();
      };
    });

    // Deuxième bloc : tout ce qui se déclenche au défilement.
    portee.current.add(() => {
      // `target` désigne l'élément observé, quand ce n'est pas celui qu'on
      // anime. Indispensable pour l'aperçu : sa `perspective` en fait le
      // parent de positionnement de son contenu, dont les décalages ne se
      // rapportent donc plus au document. On observe la section elle-même.
      const auDefilement = (enter: string, cible?: string) =>
        onScroll(cible ? { enter, target: cible, repeat: false } : { enter, repeat: false });

      /* — L'aperçu se redresse comme un panneau qu'on relève — */
      utils.set(".js-redresse", { opacity: 0, y: 70, rotateX: 26, scale: 0.94 });
      animate(".js-redresse", {
        opacity: 1,
        y: 0,
        rotateX: 0,
        scale: 1,
        duration: 1100,
        ease: "out(3)",
        autoplay: auDefilement("bottom-=120 top", ".js-apercu"),
      });

      // Opacité seulement : les pastilles portent leur `translateZ` en style
      // en ligne, qu'une animation de transform effacerait.
      utils.set(".js-flottant", { opacity: 0 });
      animate(".js-flottant", {
        opacity: 1,
        duration: 700,
        delay: stagger(150, { start: 500 }),
        ease: "out(3)",
        autoplay: auDefilement("bottom-=120 top", ".js-apercu"),
      });

      utils.set(".js-barre", { scaleY: 0 });
      animate(".js-barre", {
        scaleY: 1,
        duration: 700,
        delay: stagger(70),
        ease: "out(3)",
        autoplay: auDefilement("bottom-=160 top", ".js-apercu"),
      });

      // Les chiffres défilent jusqu'à leur valeur : on anime un objet nu et on
      // recopie sa valeur à chaque image, plutôt que d'animer du texte.
      for (const el of utils.$(".js-compteur")) {
        const cible = Number(el.getAttribute("data-vers") ?? 0);
        const monnaie = el.getAttribute("data-monnaie") === "1";
        const compteur = { v: 0 };
        animate(compteur, {
          v: cible,
          duration: 1600,
          ease: "out(4)",
          modifier: utils.round(0),
          onUpdate: () => {
            el.textContent = monnaie ? euros(compteur.v) : String(compteur.v);
          },
          autoplay: auDefilement("bottom-=160 top", ".js-apercu"),
        });
      }

      // Un observateur par élément : un seul observateur partagé déclencherait
      // tous les blocs dès que le premier entre à l'écran.
      for (const el of utils.$(".js-revele")) {
        utils.set(el, { opacity: 0, y: 30 });
        animate(el, {
          opacity: 1,
          y: 0,
          duration: 750,
          ease: "out(3)",
          autoplay: auDefilement("bottom-=80 top"),
        });
      }

      /* — Le dernier appel — */
      utils.set(".js-final", { opacity: 0, scale: 0.94 });
      animate(".js-final", {
        opacity: 1,
        scale: 1,
        duration: 800,
        ease: "out(3)",
        autoplay: auDefilement("bottom-=120 top"),
      });
    });

    /* — Le chemin : une seule ligne de temps, arrimée au défilement — */
    portee.current.add(() => {
      utils.set(".js-depart, .js-arrivee", { opacity: 0, scale: 0.4 });
      // Les jalons se retournent face à nous quand le tracé les atteint.
      utils.set(".js-jalon", { opacity: 0, scale: 0.5, rotateY: -95 });

      const parcours = createTimeline({
        autoplay: onScroll({
          target: ".js-chemin",
          // Du moment où la section entre par le bas jusqu'à ce que son pied
          // atteigne le milieu de l'écran : le dernier jalon s'allume donc
          // pendant qu'on le regarde, pas une fois sorti par le haut.
          enter: "end-=120 start",
          leave: "center end",
          // Un peu de lissage pour adoucir la molette, sans laisser le tracé
          // traîner derrière le doigt sur les grands sauts de défilement.
          sync: 0.85,
        }),
      });

      // Le tracé occupe toute la ligne de temps ; les jalons s'allument à la
      // fraction exacte où le tracé les atteint (cf. commentaire de CHEMIN).
      parcours.add(
        svg.createDrawable(".js-rail"),
        { draw: ["0 0", "0 1"], duration: 1000, ease: "linear" },
        0,
      );
      parcours.add(".js-depart", { opacity: 1, scale: 1, duration: 100, ease: "out(3)" }, 0);
      utils.$(".js-jalon").forEach((el, i) => {
        parcours.add(
          el,
          { opacity: 1, scale: 1, rotateY: 0, duration: 130, ease: "out(3)" },
          croisement(i) - 90,
        );
      });
      parcours.add(".js-arrivee", { opacity: 1, scale: 1, duration: 120, ease: "out(3)" }, 900);
    });

    return () => portee.current?.revert();
  }, []);

  return (
    // `overflow-x-clip` plutôt que `overflow-hidden` : ce dernier ferait de la
    // racine un conteneur de défilement, et l'en-tête collant ne collerait plus.
    <div ref={racine} className="relative min-h-screen overflow-x-clip bg-background">
      {/* Halos d'ambiance */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="js-orbe aurora -top-64 left-1/2 size-[46rem] -translate-x-1/2 opacity-50" />
        <div className="js-orbe aurora -left-40 top-[38rem] size-[30rem] opacity-30" />
        <div className="js-orbe aurora -right-32 top-[62rem] size-[34rem] opacity-25" />
        {/* Nappe violet → bleu → cyan sous l'accroche, signature fintech. */}
        <div className="aurora-field inset-x-0 top-[22rem] h-[38rem]" />
      </div>

      <header className="sticky top-0 z-50">
        <div
          aria-hidden
          className="js-voile pointer-events-none absolute inset-0 border-b border-border/50 bg-background/75 opacity-0 backdrop-blur-xl transition-opacity duration-300"
        />
        <div className="relative mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <Link to="/" aria-label="OCRM, accueil" className="flex items-center gap-2.5">
            <span className="relative flex size-10 shrink-0 items-center justify-center">
              <LogoTile />
              {/* L'anneau se referme au fil du défilement de la page. Sans JS il
                  reste vide : il n'est qu'un repère, jamais une information. */}
              <svg
                aria-hidden
                fill="none"
                viewBox="0 0 52 52"
                className="pointer-events-none absolute -inset-1.5"
              >
                <circle
                  className="js-anneau"
                  cx="26"
                  cy="26"
                  r={RAYON_ANNEAU}
                  stroke="url(#degrade-anneau)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray={TOUR_ANNEAU}
                  strokeDashoffset={TOUR_ANNEAU}
                  transform="rotate(-90 26 26)"
                />
                <defs>
                  <linearGradient id="degrade-anneau" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="var(--accent-from)" />
                    <stop offset="100%" stopColor="var(--accent-to)" />
                  </linearGradient>
                </defs>
              </svg>
            </span>
            <Wordmark />
            <BetaBadge />
          </Link>
          <div className="flex items-center gap-2">
            <Link
              to="/connexion"
              className="rounded-full px-4 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              Se connecter
            </Link>
            {/* L'action principale reste atteignable à tout moment du défilement :
                le visiteur convaincu au milieu de la page n'a pas à remonter. */}
            <Link
              to="/inscription"
              className="gradient-accent inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-[filter] hover:brightness-110"
            >
              Créer mon compte
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-5xl px-5">
        {/* ── Accroche ─────────────────────────────────────────────── */}
        <section className="py-16 text-center md:py-24">
          <p className="js-monte mb-7 inline-block rounded-full bg-primary/12 px-4 py-1.5 text-xs font-semibold text-primary">
            Pour freelances et auto-entrepreneurs
          </p>

          {/* Le titre est découpé en mots dès le rendu serveur : le texte reste
              intact pour les moteurs et les lecteurs d'écran. */}
          <h1 className="hero-title mx-auto max-w-4xl text-5xl md:text-7xl">
            {TITRE.map((mot, i) => (
              // Une perspective par mot : une seule pour tout le titre ferait
              // fuir les mots des bords vers un point trop excentré.
              <span
                key={mot}
                className="inline-block overflow-hidden pb-[0.08em] align-bottom"
                style={{ perspective: "700px" }}
              >
                <span
                  className={`js-mot inline-block ${i >= 2 ? "text-gradient" : ""}`}
                  style={{ transformOrigin: "50% 100%" }}
                >
                  {mot}
                </span>
                {i < TITRE.length - 1 ? <span className="inline-block">&nbsp;</span> : null}
              </span>
            ))}
          </h1>

          <p className="js-monte mx-auto mt-8 max-w-xl text-base text-muted-foreground md:text-lg">
            Agenda, contacts, tâches et finances réunis dans un espace unique. OCRM donne aux
            indépendants la vue d'ensemble qui leur manque.
          </p>

          <div className="js-monte mt-10 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Link
              ref={cta}
              to="/inscription"
              className="gradient-accent glow-accent inline-flex items-center justify-center gap-2 rounded-full px-8 py-4 text-sm font-semibold text-primary-foreground transition-[filter] hover:brightness-110"
            >
              Créer mon compte gratuitement
              <ArrowRight className="size-4" />
            </Link>
            <Link
              to="/demo"
              className="inline-flex items-center justify-center rounded-full bg-secondary/70 px-8 py-4 text-sm font-semibold transition-colors hover:bg-secondary"
            >
              Voir la démo, sans compte
            </Link>
          </div>

          {/* Les trois freins habituels — prix, carte bancaire, données — levés
              juste sous le bouton, là où l'hésitation se produit. */}
          <ul className="js-monte mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
            {[
              { icon: Check, texte: "Gratuit pour commencer" },
              { icon: ShieldCheck, texte: "Sans carte bancaire" },
              { icon: Zap, texte: "Prêt en 2 minutes" },
            ].map((r) => (
              <li key={r.texte} className="inline-flex items-center gap-1.5">
                <span className="flex size-4 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <r.icon className="size-2.5" />
                </span>
                {r.texte}
              </li>
            ))}
          </ul>

          <p className="js-monte mt-3 text-xs text-muted-foreground">
            La démo s'ouvre sur un compte fictif. Aucune inscription, aucune donnée enregistrée.
          </p>
        </section>

        {/* ── Aperçu du produit, en volume ─────────────────────────── */}
        {/* Trois couches imbriquées, chacune son rôle : la scène porte la
            perspective, `js-redresse` fait basculer la carte à l'entrée dans
            l'écran, `js-incline` suit le pointeur. Les séparer évite que les
            deux animations ne se disputent la même propriété `transform`. */}
        <section className="js-apercu pb-24" style={{ perspective: "1500px" }}>
          <div
            className="js-redresse"
            style={{ transformStyle: "preserve-3d", transformOrigin: "50% 100%" }}
          >
            <div className="js-incline relative" style={{ transformStyle: "preserve-3d" }}>
              <div className="card-soft surface-lift overflow-hidden p-4 md:p-6">
                <div className="mb-4 flex items-center gap-2">
                  <span className="size-2.5 rounded-full bg-destructive/70" />
                  <span className="size-2.5 rounded-full bg-warning/70" />
                  <span className="size-2.5 rounded-full bg-success/70" />
                  <span className="ml-2 text-xs text-muted-foreground">Tableau de bord</span>
                </div>

                <div className="gradient-accent rounded-2xl p-5 text-primary-foreground md:p-6">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] opacity-80">
                    Prochain rendez-vous
                  </p>
                  <p className="mt-1.5 font-display text-2xl font-bold tracking-[-0.03em] md:text-3xl">
                    Point d'avancement — Atelier Marchand
                  </p>
                  <p className="mt-2 text-sm opacity-85">09:00 – 10:00 · dans 2 heures · Visio</p>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3">
                  {[
                    { label: "En retard", vers: 2, monnaie: false, ton: "text-destructive" },
                    { label: "Encaissé ce mois", vers: 1040, monnaie: true, ton: "" },
                    { label: "Contacts", vers: 10, monnaie: false, ton: "" },
                  ].map((m) => (
                    <div key={m.label} className="rounded-2xl bg-muted/40 p-4">
                      <p
                        className={`js-compteur font-display text-xl font-bold tabular-nums tracking-[-0.04em] md:text-3xl ${m.ton}`}
                        data-vers={m.vers}
                        data-monnaie={m.monnaie ? "1" : "0"}
                      >
                        {m.monnaie ? euros(m.vers) : m.vers}
                      </p>
                      <p className="stat-label mt-1.5">{m.label}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-4 rounded-2xl bg-muted/40 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="stat-label">Les 7 prochains jours</p>
                    <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span className="size-2 rounded-full bg-graph-rdv" />
                      Rendez-vous
                    </span>
                  </div>
                  <div className="flex h-28 items-end gap-2 md:h-36 md:gap-3">
                    {BARRES.map((b, i) => (
                      <div key={i} className="flex h-full flex-1 flex-col justify-end gap-2">
                        <div
                          className="js-barre w-full rounded-t-lg bg-graph-rdv/85"
                          style={{ height: `${b.h}%`, transformOrigin: "bottom" }}
                        />
                        <span className="text-center text-[10px] text-muted-foreground">
                          {b.jour}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Les pastilles sont poussées vers l'avant : c'est leur écart au
                  plan de la carte qui donne le relief quand la scène s'incline.
                  Seule leur opacité est animée — toucher à `transform`
                  écraserait le `translateZ` posé ici. */}
              <div
                className="js-flottant absolute -top-5 right-2 flex items-center gap-2 rounded-full border border-border/60 bg-card/90 px-3.5 py-2 text-xs font-semibold shadow-xl backdrop-blur md:-right-6"
                style={{ transform: "translateZ(80px)" }}
              >
                <span className="flex size-5 items-center justify-center rounded-full bg-success/15 text-success">
                  <Check className="size-3" />
                </span>
                Facture réglée · 840 €
              </div>

              <div
                className="js-flottant absolute -bottom-5 left-2 flex items-center gap-2 rounded-full border border-border/60 bg-card/90 px-3.5 py-2 text-xs font-semibold shadow-xl backdrop-blur md:-left-6"
                style={{ transform: "translateZ(55px)" }}
              >
                <span className="flex size-5 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <TrendingUp className="size-3" />
                </span>
                +18 % ce trimestre
              </div>
            </div>
          </div>
        </section>

        {/* ── Le chemin ────────────────────────────────────────────── */}
        <section className="js-chemin pb-28">
          <h2 className="js-revele hero-title text-center text-3xl md:text-4xl">
            Le chemin d'une journée
          </h2>
          <p className="js-revele mx-auto mt-3 max-w-lg text-center text-sm text-muted-foreground">
            Cinq étapes, du premier café au dernier chiffre. Faites défiler : le parcours se trace
            devant vous.
          </p>

          {/* Cinq rangées de hauteur égale : le milieu de chacune tombe sur un
              croisement du rail, ce qui aligne les jalons sans calcul. */}
          <div className="relative mt-24 grid grid-cols-[4rem_1fr] grid-rows-5 gap-x-3 md:grid-cols-[1fr_5rem_1fr] md:gap-x-0">
            <div aria-hidden className="relative col-start-1 row-span-5 row-start-1 md:col-start-2">
              <svg
                fill="none"
                viewBox="0 0 100 1000"
                preserveAspectRatio="none"
                className="size-full"
              >
                {/* Le trajet restant : on voit toujours où l'on va. */}
                <path
                  d={CHEMIN}
                  className="text-border"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeDasharray="3 11"
                  strokeLinecap="round"
                />
                {/* Le trajet parcouru.
                    Pas de `non-scaling-stroke` ici : il ferait résoudre les
                    pointillés en pixels écran, alors qu'anime les calcule en
                    unités du viewBox à partir de `getTotalLength()`. Les deux
                    échelles divergent sous `preserveAspectRatio="none"` et le
                    motif se répétait, laissant un bout de trait orphelin en
                    fin de parcours. L'épaisseur varie donc d'environ 10 %
                    selon l'inclinaison — invisible à l'œil. */}
                <path
                  d={CHEMIN}
                  className="js-rail"
                  stroke="url(#degrade-chemin)"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
                <defs>
                  <linearGradient id="degrade-chemin" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent-from)" />
                    <stop offset="100%" stopColor="var(--accent-to)" />
                  </linearGradient>
                </defs>
              </svg>

              {/* Le départ : le chemin sort de sous le symbole. */}
              <LogoTile size="lg" className="js-depart absolute -top-9 left-1/2 -translate-x-1/2" />

              <span className="js-arrivee absolute -bottom-9 left-1/2 flex size-12 -translate-x-1/2 items-center justify-center rounded-2xl border border-border bg-card text-primary">
                <Flag className="size-5" />
              </span>
            </div>

            {/* Pas de fragment ici : deux éléments frères par étape, aplatis en
                une seule liste, chacun placé explicitement dans sa rangée. */}
            {ETAPES.flatMap((etape, i) => {
              const aGauche = i % 2 === 0;
              return [
                <div
                  key={`jalon-${etape.titre}`}
                  style={{ gridRow: i + 1, perspective: "700px" }}
                  className="col-start-1 self-center justify-self-center md:col-start-2"
                >
                  <span className="js-jalon flex size-11 items-center justify-center rounded-full border border-border bg-card text-primary shadow-sm">
                    <etape.icon className="size-[18px]" />
                  </span>
                </div>,
                <div
                  key={`etape-${etape.titre}`}
                  style={{ gridRow: i + 1 }}
                  className={`col-start-2 flex min-h-36 flex-col justify-center py-6 ${
                    aGauche ? "md:col-start-1 md:pr-12 md:text-right" : "md:col-start-3 md:pl-12"
                  }`}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
                    {etape.moment}
                  </p>
                  <h3 className="mt-1.5 font-display text-xl font-bold tracking-[-0.03em]">
                    {etape.titre}
                  </h3>
                  <p className="mt-2 text-sm text-muted-foreground">{etape.texte}</p>
                </div>,
              ];
            })}
          </div>
        </section>

        {/* ── Fonctionnalités ──────────────────────────────────────── */}
        <section id="fonctionnalites" className="scroll-mt-24 pb-28">
          <p className="text-center text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            Fonctionnalités
          </p>
          <h2 className="mt-3 hero-title text-center text-3xl md:text-4xl">
            Tout ce que fait OCRM
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-sm text-muted-foreground">
            Six espaces qui parlent entre eux : un rendez-vous connaît son client, une tâche connaît
            son projet, une facture connaît son mois.
          </p>

          <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {FONCTIONNALITES.map((f) => (
              <article
                key={f.titre}
                className="card-soft flex flex-col p-7 transition-transform duration-300 hover:-translate-y-1"
              >
                <span className="gradient-accent mb-5 flex size-11 items-center justify-center rounded-2xl text-primary-foreground">
                  <f.icon className="size-5" />
                </span>
                <h3 className="font-display text-lg font-semibold tracking-[-0.03em]">{f.titre}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{f.texte}</p>
                <ul className="mt-5 space-y-2 text-sm">
                  {f.points.map((point) => (
                    <li key={point} className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                        <Check className="size-2.5" />
                      </span>
                      <span className="min-w-0 text-muted-foreground">{point}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        {/* Relance après la liste des fonctionnalités : le visiteur vient de
            lire l'argumentaire, c'est le moment le plus favorable. */}
        <div className="mb-28 flex flex-col items-center gap-4 rounded-3xl bg-secondary/40 px-6 py-10 text-center sm:flex-row sm:justify-between sm:text-left">
          <div>
            <p className="font-display text-xl font-bold tracking-[-0.03em]">
              Convaincu ? Votre espace est prêt en deux minutes.
            </p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Gratuit pour commencer, sans carte bancaire.
            </p>
          </div>
          <Link
            to="/inscription"
            className="gradient-accent inline-flex shrink-0 items-center gap-2 rounded-full px-7 py-3.5 text-sm font-semibold text-primary-foreground transition-[filter] hover:brightness-110"
          >
            Créer mon compte
            <ArrowRight className="size-4" />
          </Link>
        </div>

        {/* ── Questions fréquentes ─────────────────────────────────── */}
        <section id="faq" className="scroll-mt-24 pb-28">
          <p className="text-center text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            Questions fréquentes
          </p>
          <h2 className="mt-3 hero-title text-center text-3xl md:text-4xl">
            Ce qu'on nous demande le plus
          </h2>

          {/* <details> natif : ouverture au clavier, au toucher et sans
              JavaScript — et le contenu reste lisible par les moteurs. */}
          <div className="mx-auto mt-10 max-w-2xl space-y-3">
            {FAQ.map((item) => (
              <details
                key={item.question}
                className="card-soft group px-6 py-1 [&_summary]:list-none"
              >
                <summary className="flex cursor-pointer items-center justify-between gap-4 py-5 text-left text-sm font-semibold">
                  <span className="min-w-0">{item.question}</span>
                  <span
                    aria-hidden
                    className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary/70 text-primary transition-transform duration-300 group-open:rotate-45"
                  >
                    <Plus className="size-3.5" />
                  </span>
                </summary>
                <p className="pb-6 pr-11 text-sm leading-relaxed text-muted-foreground">
                  {item.reponse}
                </p>
              </details>
            ))}
          </div>
        </section>

        {/* ── Dernier appel ────────────────────────────────────────── */}
        <section className="js-final pb-24">
          <div className="card-soft relative overflow-hidden p-10 text-center md:p-14">
            <div
              aria-hidden
              className="js-orbe aurora -top-32 left-1/2 size-[26rem] -translate-x-1/2 opacity-40"
            />
            <div className="relative">
              {/* La charte décrit le symbole comme des plans qui se succèdent
                  en profondeur : ici ils le sont pour de bon, écartés sur l'axe
                  Z et lentement tournés. */}
              <div
                className="mx-auto grid size-16 place-items-center"
                style={{ perspective: "460px" }}
              >
                <div
                  className="js-logo3d relative size-12"
                  style={{ transformStyle: "preserve-3d" }}
                >
                  {ARCS_LOGO.map((d, i) => (
                    <svg
                      key={d}
                      aria-hidden
                      fill="none"
                      viewBox="0 0 32 32"
                      className="absolute inset-0 size-full text-primary"
                      style={{ transform: `translateZ(${(1 - i) * 15}px)`, opacity: 1 - i * 0.2 }}
                    >
                      <path d={d} stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                    </svg>
                  ))}
                </div>
              </div>
              <h2 className="mt-5 hero-title text-3xl md:text-4xl">
                Reprenez la main sur votre activité
              </h2>
              <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">
                Créez votre espace gratuitement, ou parcourez d'abord la démo. Sans carte bancaire,
                sans engagement.
              </p>
              <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row">
                <Link
                  to="/inscription"
                  className="gradient-accent glow-accent inline-flex items-center justify-center gap-2 rounded-full px-8 py-4 text-sm font-semibold text-primary-foreground transition-all hover:brightness-110 active:scale-[0.97]"
                >
                  Créer mon compte gratuitement
                  <ArrowRight className="size-4" />
                </Link>
                <Link
                  to="/demo"
                  className="inline-flex items-center justify-center rounded-full bg-secondary/70 px-8 py-4 text-sm font-semibold transition-colors hover:bg-secondary"
                >
                  Voir la démo
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative flex flex-col items-center gap-4 py-10 pb-28 text-sm text-muted-foreground md:pb-10">
        <span className="js-logo-pied inline-flex items-center gap-2">
          <svg viewBox="0 0 32 32" fill="none" className="size-4" aria-hidden>
            <g stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
              {ARCS_LOGO.map((d) => (
                <path key={d} className="js-trait" d={d} />
              ))}
            </g>
          </svg>
          OCRM — l'espace de pilotage des indépendants.
        </span>

        {/* Les mentions légales doivent rester accessibles à tout visiteur,
            sans compte : c'est ce qu'impose l'article 6 de la LCEN. */}
        <nav
          aria-label="Informations légales"
          className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs"
        >
          <Link to="/mentions-legales" className="hover:text-foreground">
            Mentions légales
          </Link>
          <Link to="/conditions-generales" className="hover:text-foreground">
            Conditions d'utilisation
          </Link>
          <Link to="/confidentialite" className="hover:text-foreground">
            Confidentialité
          </Link>
          <Link to="/sous-traitance" className="hover:text-foreground">
            Sous-traitance des données
          </Link>
        </nav>
      </footer>

      {/* Barre d'action mobile : sur téléphone, le bouton d'accroche sort de
          l'écran dès le premier défilement. Elle le remet à portée de pouce. */}
      <div className="fixed inset-x-0 bottom-0 z-50 border-t border-border/50 bg-background/85 px-4 py-3 backdrop-blur-xl md:hidden">
        <div className="flex items-center gap-2">
          <Link
            to="/demo"
            className="inline-flex flex-1 items-center justify-center rounded-full bg-secondary/70 px-4 py-3 text-sm font-semibold transition-colors hover:bg-secondary"
          >
            Démo
          </Link>
          <Link
            to="/inscription"
            className="gradient-accent inline-flex flex-[2] items-center justify-center gap-1.5 rounded-full px-4 py-3 text-sm font-semibold text-primary-foreground transition-[filter] hover:brightness-110"
          >
            Créer mon compte
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
