/**
 * Projets — types et règles de gestion.
 *
 * Le projet ne vaut que par ce qu'il croise : sans les tâches il n'a pas
 * d'avancement, sans les transactions pas de marge, sans le plan de charge pas
 * de verdict sur l'échéance. Les calculs vivent donc ici, pas dans les pages.
 */
import type { EventRow, Task, Transaction } from "./solo";

export type ProjectStatus = "prospect" | "en_cours" | "en_pause" | "termine" | "abandonne";

export type Project = {
  id: string;
  workspace_id: string;
  created_by: string | null;
  updated_by: string | null;
  name: string;
  description: string | null;
  contact_id: string | null;
  status: ProjectStatus;
  color: number;
  starts_on: string | null;
  due_on: string | null;
  completed_on: string | null;
  budget_ht: number | null;
  created_at: string;
  updated_at: string;
};

/* ── Vocabulaire ─────────────────────────────────────────────────────────── */

export const PROJECT_STATUSES = [
  { value: "prospect", label: "Prospect", class: "bg-chart-1/15 text-chart-1", dot: "bg-chart-1" },
  { value: "en_cours", label: "En cours", class: "bg-chart-2/15 text-chart-2", dot: "bg-chart-2" },
  { value: "en_pause", label: "En pause", class: "bg-terre/15 text-terre", dot: "bg-terre" },
  { value: "termine", label: "Terminé", class: "bg-success/15 text-success", dot: "bg-success" },
  {
    value: "abandonne",
    label: "Abandonné",
    class: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground/50",
  },
] as const;

export const projectStatusMeta = (v: string) =>
  PROJECT_STATUSES.find((s) => s.value === v) ?? PROJECT_STATUSES[1];

/**
 * Palette des projets.
 *
 * Un index et non une couleur libre : ces six teintes viennent du système de
 * design, elles se comportent dans les deux thèmes et restent distinguables en
 * vision des couleurs déficiente.
 */
// Chaque classe est écrite en toutes lettres. Tailwind analyse le code source
// à plat : une classe assemblée à l'exécution — par concaténation ou par
// `replace` — n'est jamais générée, et le style disparaît sans erreur.
export const PROJECT_COLORS = [
  { dot: "bg-chart-1", soft: "bg-chart-1/12", text: "text-chart-1", bord: "border-chart-1" },
  { dot: "bg-chart-2", soft: "bg-chart-2/12", text: "text-chart-2", bord: "border-chart-2" },
  { dot: "bg-chart-3", soft: "bg-chart-3/12", text: "text-chart-3", bord: "border-chart-3" },
  { dot: "bg-chart-4", soft: "bg-chart-4/12", text: "text-chart-4", bord: "border-chart-4" },
  { dot: "bg-chart-5", soft: "bg-chart-5/12", text: "text-chart-5", bord: "border-chart-5" },
  { dot: "bg-terre", soft: "bg-terre/12", text: "text-terre", bord: "border-terre" },
] as const;

export const projectColor = (i: number) =>
  PROJECT_COLORS[Math.min(PROJECT_COLORS.length - 1, Math.max(0, i))]!;

/** Date du jour au format ISO court, en heure locale et non UTC. */
export const aujourdhui = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/* ── Avancement ──────────────────────────────────────────────────────────── */

export type Avancement = {
  total: number;
  faites: number;
  /** Part réalisée, de 0 à 1. Vaut 0 quand le projet n'a aucune tâche. */
  part: number;
  minutesEstimees: number;
  minutesRestantes: number;
  /** Tâches restantes sans estimation : elles faussent le reste à faire. */
  sansEstimation: number;
};

export function avancement(taches: Task[]): Avancement {
  let faites = 0;
  let minutesEstimees = 0;
  let minutesRestantes = 0;
  let sansEstimation = 0;

  for (const t of taches) {
    const estimation = t.estimated_minutes ?? 0;
    minutesEstimees += estimation;
    if (t.status === "terminee") {
      faites += 1;
    } else {
      minutesRestantes += estimation;
      if (!t.estimated_minutes) sansEstimation += 1;
    }
  }

  return {
    total: taches.length,
    faites,
    part: taches.length === 0 ? 0 : faites / taches.length,
    minutesEstimees,
    minutesRestantes,
    sansEstimation,
  };
}

/* ── Argent ──────────────────────────────────────────────────────────────── */

/**
 * Arrondi au centime. Des sommes de nombres décimaux laissent des poussières :
 * 0,30 − 0,10 − 0,20 s'affichait « −0,00 € », en rouge.
 */
export const centimes = (n: number) => Math.round(n * 100) / 100 || 0;

/** Les totaux sont en euros : additionner des dollars les fausserait en silence. */
export const enEuros = <T extends { currency: string }>(operations: T[]) =>
  operations.filter((o) => !o.currency || o.currency === "EUR");

export type Bilan = { encaisse: number; depense: number; marge: number; reste: number };

/** `reste` est ce qu'il reste à encaisser sur le budget annoncé. */
export function bilan(operations: Transaction[], budget: number | null): Bilan {
  let encaisse = 0;
  let depense = 0;
  for (const o of enEuros(operations)) {
    if (o.direction === "recu") encaisse += Number(o.amount);
    else depense += Number(o.amount);
  }
  return {
    encaisse: centimes(encaisse),
    depense: centimes(depense),
    marge: centimes(encaisse - depense),
    reste: budget === null ? 0 : centimes(Math.max(0, budget - encaisse)),
  };
}

/* ── Tenue de l'échéance ─────────────────────────────────────────────────── */

export type Verdict =
  | { etat: "sans_echeance" }
  | { etat: "sans_estimation" }
  | { etat: "depasse"; joursDeRetard: number }
  | { etat: "tendu" | "tenable"; heuresRestantes: number; heuresDisponibles: number };

/**
 * Le projet tient-il son échéance ?
 *
 * On compare le reste à faire à la capacité réellement disponible d'ici
 * l'échéance — c'est-à-dire la capacité hebdomadaire moins ce qui est déjà
 * pris ailleurs. C'est le seul croisement qui répond à la vraie question :
 * « est-ce que je vais y arriver ? »
 *
 * `heuresDejaPrises` vient du plan de charge, tous projets confondus.
 */
export function verdict(
  projet: Project,
  avance: Avancement,
  capaciteHebdo: number,
  heuresDejaPrises: number,
  ref = aujourdhui(),
): Verdict {
  if (!projet.due_on) return { etat: "sans_echeance" };
  // Terminé, abandonné ou en pause : l'échéance ne se juge plus.
  if (projet.status !== "en_cours" && projet.status !== "prospect") {
    return { etat: "sans_echeance" };
  }

  const jours = Math.round((Date.parse(projet.due_on) - Date.parse(ref)) / 86_400_000);
  if (jours < 0) return { etat: "depasse", joursDeRetard: -jours };

  // Une estimation absente ne se remplace pas par zéro : mieux vaut ne rien
  // conclure que d'annoncer à tort que le projet tient.
  if (avance.sansEstimation > 0 && avance.minutesRestantes === 0) {
    return { etat: "sans_estimation" };
  }

  const heuresRestantes = avance.minutesRestantes / 60;
  const heuresDisponibles = Math.max(0, (jours / 7) * capaciteHebdo - heuresDejaPrises);

  return {
    etat: heuresRestantes > heuresDisponibles ? "tendu" : "tenable",
    heuresRestantes,
    heuresDisponibles,
  };
}

/* ── Regroupements ───────────────────────────────────────────────────────── */

export const tachesDe = (taches: Task[], projetId: string) =>
  taches.filter((t) => t.project_id === projetId);

export const evenementsDe = (evenements: EventRow[], projetId: string) =>
  evenements.filter((e) => e.project_id === projetId);

export const operationsDe = (operations: Transaction[], projetId: string) =>
  operations.filter((o) => o.project_id === projetId);

/** Les projets qu'on veut voir en tête : actifs d'abord, puis par échéance. */
export const ordreProjets = (a: Project, b: Project) => {
  const actif = (p: Project) => (p.status === "en_cours" ? 0 : p.status === "prospect" ? 1 : 2);
  return (
    actif(a) - actif(b) ||
    (a.due_on ?? "9999-12-31").localeCompare(b.due_on ?? "9999-12-31") ||
    a.name.localeCompare(b.name, "fr")
  );
};
