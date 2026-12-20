/**
 * Navigation — destinations et barre du bas personnalisable.
 *
 * La barre du téléphone ne peut pas tout montrer : sept entrées y tenaient,
 * mais avec des libellés de 10 px et des cibles trop serrées pour un pouce.
 * Plutôt que d'imposer un choix, on laisse chacun garder sous la main ce qu'il
 * ouvre vraiment tous les jours — un comptable ouvre Finances, un consultant
 * ouvre son Agenda.
 */
import {
  CalendarDays,
  CheckSquare,
  FolderKanban,
  Gauge,
  LayoutDashboard,
  User,
  Users,
  Wallet,
} from "lucide-react";
import { useSyncExternalStore } from "react";

export type Destination = {
  to: string;
  label: string;
  /** Libellé court, pour la barre du bas. */
  short: string;
  icon: typeof LayoutDashboard;
};

export const NAV: Destination[] = [
  { to: "/tableau-de-bord", label: "Tableau de bord", short: "Accueil", icon: LayoutDashboard },
  { to: "/projets", label: "Projets", short: "Projets", icon: FolderKanban },
  { to: "/agenda", label: "Agenda", short: "Agenda", icon: CalendarDays },
  { to: "/contacts", label: "Contacts", short: "Contacts", icon: Users },
  { to: "/taches", label: "Tâches", short: "Tâches", icon: CheckSquare },
  { to: "/plan-de-charge", label: "Plan de charge", short: "Charge", icon: Gauge },
  { to: "/finances", label: "Finances", short: "Finances", icon: Wallet },
];

/**
 * Le profil vit hors de la navigation principale.
 *
 * Il se consulte une fois par mois : lui garder une place dans une barre déjà
 * à l'étroit se paierait sur les écrans qu'on ouvre tous les jours. Il reste
 * atteignable par l'en-tête, par le tiroir « Plus » et par la barre latérale.
 */
export const PROFIL: Destination = {
  to: "/profil",
  label: "Mon profil",
  short: "Profil",
  icon: User,
};

/** Choix par défaut, retenu sur l'usage quotidien d'un indépendant. */
export const BARRE_DEFAUT = ["/tableau-de-bord", "/agenda", "/taches", "/projets"];

/**
 * Bornes du nombre d'entrées.
 *
 * En dessous de trois la barre perd son intérêt ; au-delà de cinq les libellés
 * redeviennent illisibles sur un écran étroit — c'est précisément le défaut
 * qu'on corrige.
 */
export const BARRE_MIN = 3;
export const BARRE_MAX = 5;

const CLE = "ocrm:barre-navigation";

const valide = (chemins: unknown): chemins is string[] =>
  Array.isArray(chemins) &&
  chemins.length >= BARRE_MIN &&
  chemins.length <= BARRE_MAX &&
  chemins.every((c) => typeof c === "string" && NAV.some((d) => d.to === c));

/**
 * Instantané mémorisé.
 *
 * `useSyncExternalStore` compare les instantanés par identité : reconstruire le
 * tableau à chaque lecture provoquerait un rendu sans fin.
 */
let cache: string[] = BARRE_DEFAUT;
let cacheBrut: string | null = null;

function lire(): string[] {
  if (typeof window === "undefined") return BARRE_DEFAUT;
  let brut: string | null = null;
  try {
    brut = window.localStorage.getItem(CLE);
  } catch {
    return BARRE_DEFAUT;
  }
  if (brut === cacheBrut) return cache;
  cacheBrut = brut;
  if (!brut) {
    cache = BARRE_DEFAUT;
    return cache;
  }
  try {
    const lu: unknown = JSON.parse(brut);
    // Une préférence corrompue ou pointant vers une page disparue ne doit pas
    // vider la barre : on retombe sur le choix par défaut.
    cache = valide(lu) ? lu : BARRE_DEFAUT;
  } catch {
    cache = BARRE_DEFAUT;
  }
  return cache;
}

const ecouteurs = new Set<() => void>();
const prevenir = () => ecouteurs.forEach((f) => f());

function abonner(f: () => void) {
  ecouteurs.add(f);
  // Un autre onglet peut modifier la préférence.
  window.addEventListener("storage", f);
  return () => {
    ecouteurs.delete(f);
    window.removeEventListener("storage", f);
  };
}

/** La barre du bas, réactive : la modifier met à jour toutes les vues ouvertes. */
export function useBarreMobile(): string[] {
  return useSyncExternalStore(abonner, lire, () => BARRE_DEFAUT);
}

function ecrire(chemins: string[]) {
  try {
    if (valide(chemins)) window.localStorage.setItem(CLE, JSON.stringify(chemins));
    else window.localStorage.removeItem(CLE);
  } catch {
    /* stockage bloqué : la barre reste au choix par défaut */
  }
  prevenir();
}

/**
 * Modifie la barre à partir de son état courant, et non de celui capturé au
 * dernier rendu : deux appuis rapprochés arrivent avant le re-rendu, et le
 * second écraserait sinon le premier.
 */
export function modifierBarre(maj: (courant: string[]) => string[]) {
  ecrire(maj(lire()));
}

export const reinitialiserBarre = () => ecrire([]);
