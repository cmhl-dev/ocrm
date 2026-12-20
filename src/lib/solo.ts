import type { Tables } from "./db-types";

export type Contact = Tables<"contacts">;
export type Profile = Tables<"profiles">;

export type EventRow = Tables<"events">;
export type Transaction = Tables<"transactions">;
export type Task = Tables<"tasks">;

/** Capacité retenue quand le profil n'est pas encore chargé. */
export const CAPACITE_PAR_DEFAUT = 35;

export const TX_CATEGORIES = [
  { value: "vente", label: "Vente" },
  { value: "prestation", label: "Prestation" },
  { value: "abonnement", label: "Abonnement" },
  { value: "fourniture", label: "Fourniture" },
  { value: "deplacement", label: "Déplacement" },
  { value: "impot", label: "Impôts & taxes" },
  { value: "salaire", label: "Rémunération" },
  { value: "autre", label: "Autre" },
] as const;

export const TX_DIRECTIONS = [
  { value: "recu", label: "Somme reçue", short: "Reçu", class: "bg-success/15 text-success" },
  {
    value: "paye",
    label: "Somme payée",
    short: "Payé",
    class: "bg-destructive/15 text-destructive",
  },
] as const;

export const txCategoryLabel = (v: string) =>
  TX_CATEGORIES.find((c) => c.value === v)?.label ?? "Autre";
export const txDirectionMeta = (v: string) =>
  TX_DIRECTIONS.find((d) => d.value === v) ?? TX_DIRECTIONS[0];

/**
 * Montant formaté dans sa devise. Une devise illisible (fiche ancienne ou
 * importée) ne doit jamais faire tomber la page : `Intl.NumberFormat` lève une
 * erreur sur un code mal formé, on retombe alors sur le nombre suivi du code.
 */
export const formatMoney = (amount: number, currency = "EUR") => {
  const devise = (currency || "EUR").trim().toUpperCase();
  try {
    return new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: devise,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    const nombre = new Intl.NumberFormat("fr-FR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
    return `${nombre}\u00a0${devise}`;
  }
};

export const CATEGORIES = [
  {
    value: "client",
    label: "Client",
    class: "bg-chart-3/15 text-chart-3",
    dot: "bg-chart-3",
    avatar: "bg-chart-3/15 text-chart-3",
  },
  {
    value: "prospect",
    label: "Prospect",
    class: "bg-chart-1/15 text-chart-1",
    dot: "bg-chart-1",
    avatar: "bg-chart-1/15 text-chart-1",
  },
  {
    value: "fournisseur",
    label: "Fournisseur",
    class: "bg-chart-2/15 text-chart-2",
    dot: "bg-chart-2",
    avatar: "bg-chart-2/15 text-chart-2",
  },
  {
    value: "partenaire",
    label: "Partenaire",
    class: "bg-chart-5/15 text-chart-5",
    dot: "bg-chart-5",
    avatar: "bg-chart-5/15 text-chart-5",
  },
  {
    value: "autre",
    label: "Autre",
    class: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground",
    avatar: "bg-muted text-muted-foreground",
  },
] as const;

export const EVENT_TYPES = [
  {
    value: "rdv_client",
    label: "Rendez-vous client",
    dot: "bg-chart-1",
    soft: "bg-chart-1/12",
    class: "bg-chart-1/15 text-chart-1",
  },
  {
    value: "reunion",
    label: "Réunion",
    dot: "bg-chart-2",
    soft: "bg-chart-2/12",
    class: "bg-chart-2/15 text-chart-2",
  },
  {
    value: "appel",
    label: "Appel",
    dot: "bg-chart-3",
    soft: "bg-chart-3/12",
    class: "bg-chart-3/15 text-chart-3",
  },
  {
    value: "tache_bloquee",
    label: "Tâche bloquée",
    dot: "bg-chart-4",
    soft: "bg-chart-4/12",
    class: "bg-chart-4/15 text-chart-4",
  },
  {
    value: "perso",
    label: "Perso",
    dot: "bg-chart-5",
    soft: "bg-chart-5/12",
    class: "bg-chart-5/15 text-chart-5",
  },
] as const;

export const PRIORITIES = [
  { value: "basse", label: "Basse", class: "bg-muted text-muted-foreground" },
  { value: "moyenne", label: "Moyenne", class: "bg-warning/15 text-warning" },
  { value: "haute", label: "Haute", class: "bg-destructive/15 text-destructive" },
] as const;

export const STATUSES = [
  {
    value: "a_faire",
    label: "À faire",
    short: "À faire",
    class: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground/50",
  },
  {
    value: "en_cours",
    label: "En cours",
    short: "En cours",
    class: "bg-chart-2/15 text-chart-2",
    dot: "bg-chart-2",
  },
  {
    // La tâche est lancée mais dépend d'un tiers : retour client, livraison.
    value: "en_attente",
    label: "En attente",
    short: "Attente",
    class: "bg-terre/15 text-terre",
    dot: "bg-terre",
  },
  {
    value: "terminee",
    label: "Terminée",
    short: "Terminée",
    class: "bg-success/15 text-success",
    dot: "bg-success",
  },
] as const;

export const statusMeta = (v: string) => STATUSES.find((s) => s.value === v) ?? STATUSES[0];

export const categoryMeta = (v: string) => CATEGORIES.find((c) => c.value === v) ?? CATEGORIES[4];
export const eventMeta = (v: string) => EVENT_TYPES.find((c) => c.value === v) ?? EVENT_TYPES[0];
export const priorityMeta = (v: string) => PRIORITIES.find((c) => c.value === v) ?? PRIORITIES[0];
export const statusLabel = (v: string) => STATUSES.find((c) => c.value === v)?.label ?? v;

export const contactName = (c: Pick<Contact, "first_name" | "last_name" | "company">) =>
  [c.first_name, c.last_name].filter(Boolean).join(" ").trim() || c.company || "Sans nom";

export const initials = (c: Pick<Contact, "first_name" | "last_name" | "company">) =>
  (
    contactName(c)
      .split(" ")
      .map((p) => p[0])
      .slice(0, 2)
      .join("") || "?"
  ).toUpperCase();
