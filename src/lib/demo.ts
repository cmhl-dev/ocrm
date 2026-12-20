/**
 * Mode démo — l'application entière tourne sur un jeu de données fictives,
 * en mémoire, sans base ni authentification.
 *
 * Aucun compte, aucun mot de passe, aucune écriture sur le serveur : les données
 * vivent dans l'onglet. Elles sont conservées le temps de la session (les
 * créations et modifications survivent à un rechargement) et disparaissent à la
 * fermeture de l'onglet ou en quittant la démo.
 *
 * Les dates sont calculées à partir du jour d'ouverture, pour que la démo
 * paraisse toujours vivante.
 */
import { addDays, addHours, formatISO, startOfDay, subDays } from "date-fns";

import { ordreProjets, type Project } from "./projets";
import type { Contact, EventRow, Profile, Task, Transaction } from "./solo";

const FLAG = "ocrm-demo";
const SNAPSHOT = "ocrm-demo-data";

export type DemoTable = "contacts" | "events" | "tasks" | "transactions" | "projects";

type DemoState = {
  profile: Profile;
  contacts: Contact[];
  events: EventRow[];
  tasks: Task[];
  transactions: Transaction[];
  projects: Project[];
};

/* ── Drapeau de session ──────────────────────────────────────────────────── */

export function isDemo(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(FLAG) === "1";
  } catch {
    return false;
  }
}

export function startDemo() {
  state = null;
  try {
    window.sessionStorage.setItem(FLAG, "1");
    window.sessionStorage.removeItem(SNAPSHOT);
  } catch {
    /* stockage indisponible : la démo tourne quand même en mémoire */
  }
}

export function stopDemo() {
  state = null;
  try {
    window.sessionStorage.removeItem(FLAG);
    window.sessionStorage.removeItem(SNAPSHOT);
  } catch {
    /* rien à nettoyer */
  }
}

/**
 * Quitte la démonstration et revient à l'accueil par un rechargement complet.
 *
 * Une navigation interne laisserait la coque de l'application montée un
 * instant : ses requêtes repartiraient vers la vraie API, recevraient un 401
 * et enverraient le visiteur sur la page de connexion au lieu de l'accueil.
 */
export function quitterDemo() {
  stopDemo();
  window.location.assign("/");
}

/* ── Jeu de données ──────────────────────────────────────────────────────── */

const U = "demo-user";
const iso = (d: Date) => formatISO(d);
const day = (d: Date) => formatISO(d, { representation: "date" });

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `demo-${Math.random().toString(36).slice(2, 11)}`;

function seed(): DemoState {
  const now = new Date();
  const today = startOfDay(now);

  const contact = (
    id: string,
    first_name: string,
    last_name: string,
    company: string | null,
    job_title: string | null,
    email: string | null,
    phone: string | null,
    category: Contact["category"],
    tags: string[],
    notes: string | null,
    addedDaysAgo: number,
    touchedDaysAgo: number,
  ): Contact => ({
    id,
    workspace_id: U,
    created_by: U,
    updated_by: U,
    first_name,
    last_name,
    company,
    job_title,
    email,
    phone,
    address: null,
    website: null,
    category,
    tags,
    notes,
    created_at: iso(subDays(now, addedDaysAgo)),
    updated_at: iso(subDays(now, touchedDaysAgo)),
  });

  const contacts: Contact[] = [
    contact(
      "d-c1",
      "Léa",
      "Marchand",
      "Atelier Marchand",
      "Fondatrice",
      "lea@atelier-marchand.fr",
      "06 12 34 56 78",
      "client",
      ["fidèle", "identité visuelle"],
      "Travaille avec nous depuis deux ans. Préfère être appelée le matin.",
      210,
      1,
    ),
    contact(
      "d-c2",
      "Karim",
      "Belaïd",
      "Studio Nord",
      "Directeur artistique",
      "karim@studionord.fr",
      "07 88 44 21 09",
      "prospect",
      ["à relancer"],
      "Devis envoyé, en attente de retour du comité.",
      24,
      2,
    ),
    contact(
      "d-c3",
      "Sophie",
      "Renard",
      "Papeterie du Canal",
      "Responsable production",
      "contact@papeterie-canal.fr",
      "01 44 55 66 77",
      "fournisseur",
      ["impression"],
      "Délai standard : 5 jours ouvrés. Remise de 10 % au-delà de 500 €.",
      380,
      6,
    ),
    contact(
      "d-c4",
      "Thomas",
      "Girard",
      "Girard & Associés",
      "Consultant",
      "t.girard@girard-associes.fr",
      null,
      "partenaire",
      ["apporteur d'affaires"],
      "Nous adresse deux à trois clients par an.",
      150,
      9,
    ),
    contact(
      "d-c5",
      "Inès",
      "Roussel",
      "Boulangerie Roussel",
      null,
      "ines.roussel@mail.fr",
      "06 45 78 90 12",
      "client",
      ["local", "menu"],
      "Refonte de la carte deux fois par an, au printemps et à l'automne.",
      95,
      12,
    ),
    contact(
      "d-c6",
      "Mathieu",
      "Perrin",
      "Cabinet Perrin",
      "Expert-comptable",
      "m.perrin@cabinet-perrin.fr",
      "01 23 45 67 89",
      "autre",
      ["comptabilité"],
      "Bilan à transmettre avant fin avril.",
      420,
      18,
    ),
    contact(
      "d-c7",
      "Amina",
      "Cherif",
      "Vélo Cité",
      "Chargée de communication",
      "amina@velocite.fr",
      "06 33 22 11 00",
      "prospect",
      ["premier contact"],
      "Rencontrée au salon. Cherche une refonte de site pour l'automne.",
      11,
      3,
    ),
    contact(
      "d-c8",
      "Pierre",
      "Lambert",
      "Domaine des Ormes",
      "Gérant",
      "pierre@domaine-des-ormes.fr",
      "02 99 12 34 56",
      "client",
      ["saisonnier", "étiquettes"],
      null,
      300,
      21,
    ),
    contact(
      "d-c9",
      "Julie",
      "Nguyen",
      "Encre & Co",
      null,
      "julie@encre-co.fr",
      null,
      "fournisseur",
      ["papier"],
      "Bon rapport qualité-prix sur les petits tirages.",
      170,
      34,
    ),
    contact(
      "d-c10",
      "Hugo",
      "Fabre",
      null,
      "Développeur indépendant",
      "hugo.fabre@mail.fr",
      "06 77 88 99 00",
      "partenaire",
      ["web", "sous-traitance"],
      "Prend l'intégration quand le planning déborde.",
      60,
      40,
    ),
  ];

  const event = (
    id: string,
    title: string,
    start: Date,
    hours: number,
    type: EventRow["type"],
    location: string | null,
    contact_id: string | null,
    description: string | null = null,
    projet: string | null = null,
  ): EventRow => ({
    id,
    workspace_id: U,
    created_by: U,
    updated_by: U,
    assigned_to: null,
    title,
    description,
    starts_at: iso(start),
    ends_at: iso(addHours(start, hours)),
    all_day: false,
    location,
    type,
    status: "confirme",
    contact_id,
    project_id: projet,
    created_at: iso(subDays(now, 14)),
    updated_at: iso(subDays(now, 14)),
  });

  const events: EventRow[] = [
    // Passé proche
    event(
      "d-e1",
      "Restitution identité — Atelier Marchand",
      addHours(subDays(today, 6), 10),
      2,
      "rdv_client",
      "Visio",
      "d-c1",
      null,
      "d-p1",
    ),
    event(
      "d-e2",
      "Point mensuel comptable",
      addHours(subDays(today, 3), 9),
      1,
      "reunion",
      "Visio",
      "d-c6",
    ),
    event(
      "d-e3",
      "Appel de découverte — Vélo Cité",
      addHours(subDays(today, 2), 15),
      1,
      "appel",
      null,
      "d-c7",
    ),

    // Aujourd'hui
    event(
      "d-e4",
      "Point d'avancement — Atelier Marchand",
      addHours(today, 9),
      1,
      "rdv_client",
      "Visio",
      "d-c1",
      "Revue des trois pistes de logo.",
      "d-p1",
    ),
    event("d-e5", "Appel de cadrage — Studio Nord", addHours(today, 11), 1, "appel", null, "d-c2"),
    event(
      "d-e6",
      "Bon à tirer — Papeterie du Canal",
      addHours(today, 14),
      1,
      "reunion",
      "12 rue du Canal",
      "d-c3",
    ),
    event("d-e7", "Sport", addHours(today, 18), 1, "perso", null, null),

    // Cette semaine et la suivante
    event(
      "d-e8",
      "Présentation des étiquettes",
      addHours(addDays(today, 1), 10),
      2,
      "rdv_client",
      "Domaine des Ormes",
      "d-c8",
    ),
    event(
      "d-e9",
      "Attente retour comité Studio Nord",
      addHours(addDays(today, 1), 16),
      1,
      "tache_bloquee",
      null,
      "d-c2",
    ),
    event(
      "d-e10",
      "Nouvelle carte — Boulangerie Roussel",
      addHours(addDays(today, 2), 9),
      2,
      "rdv_client",
      "Sur place",
      "d-c5",
    ),
    event(
      "d-e11",
      "Café partenaires",
      addHours(addDays(today, 2), 15),
      1,
      "reunion",
      "Le Comptoir",
      "d-c4",
    ),
    event(
      "d-e12",
      "Brief intégration avec Hugo",
      addHours(addDays(today, 3), 11),
      1,
      "appel",
      null,
      "d-c10",
    ),
    event(
      "d-e13",
      "Atelier direction artistique",
      addHours(addDays(today, 4), 10),
      3,
      "rdv_client",
      "Studio",
      "d-c1",
    ),
    event("d-e14", "Relance prospects", addHours(addDays(today, 5), 9), 2, "appel", null, null),

    // Cas limites que l'agenda doit savoir afficher : un chevauchement horaire,
    // et un événement qui court sur plusieurs jours.
    event("d-e14b", "Appel fournisseur", addHours(addDays(today, 5), 10), 1, "appel", null, "d-c9"),
    {
      id: "d-e14c",
      workspace_id: U,
      created_by: U,
      updated_by: U,
      assigned_to: null,
      title: "Salon professionnel",
      description: "Stand B12, prévoir les cartes et le kakemono.",
      starts_at: iso(addDays(today, 3)),
      ends_at: iso(addHours(addDays(today, 5), 23)),
      all_day: true,
      project_id: null,
      location: "Parc des expositions",
      status: "confirme",
      type: "reunion",
      contact_id: null,
      created_at: iso(subDays(now, 30)),
      updated_at: iso(subDays(now, 30)),
    },
    event(
      "d-e15",
      "Déjeuner Vélo Cité",
      addHours(addDays(today, 8), 12),
      2,
      "rdv_client",
      "Chez Marcel",
      "d-c7",
    ),
    event(
      "d-e16",
      "Point trimestriel",
      addHours(addDays(today, 12), 9),
      2,
      "reunion",
      "Visio",
      "d-c6",
    ),
    event(
      "d-e17",
      "Livraison site Vélo Cité",
      addHours(addDays(today, 19), 14),
      2,
      "rdv_client",
      "Visio",
      "d-c7",
    ),
  ];

  const task = (
    id: string,
    title: string,
    due: Date | null,
    priority: Task["priority"],
    status: Task["status"],
    contact_id: string | null,
    description: string | null = null,
    minutes: number | null = null,
    projet: string | null = null,
  ): Task => ({
    id,
    workspace_id: U,
    created_by: U,
    updated_by: U,
    assigned_to: null,
    title,
    description,
    due_date: due ? day(due) : null,
    priority,
    status,
    contact_id,
    project_id: projet,
    estimated_minutes: minutes,
    // Position 0 : le kanban retombe alors sur le tri par échéance, jusqu'au
    // premier glisser-déposer qui numérote la colonne.
    position: 0,
    completed_at: status === "terminee" ? iso(subDays(now, 2)) : null,
    created_at: iso(subDays(now, 10)),
    updated_at: iso(subDays(now, 4)),
  });

  const tasks: Task[] = [
    task(
      "d-t1",
      "Relancer la facture 2026-041",
      subDays(today, 4),
      "haute",
      "a_faire",
      "d-c1",
      "Échéance dépassée de deux semaines.",
      30,
      "d-p1",
    ),
    task(
      "d-t2",
      "Envoyer le devis à Studio Nord",
      subDays(today, 1),
      "haute",
      "en_cours",
      "d-c2",
      null,
      90,
      "d-p4",
    ),
    task(
      "d-t3",
      "Préparer les planches du point d'avancement",
      today,
      "moyenne",
      "en_cours",
      "d-c1",
      null,
      240,
      "d-p1",
    ),
    task(
      "d-t4",
      "Commander le papier pour les étiquettes",
      today,
      "haute",
      "a_faire",
      "d-c9",
      null,
      20,
      "d-p3",
    ),
    task(
      "d-t5",
      "Chiffrer la refonte Vélo Cité",
      addDays(today, 1),
      "haute",
      "a_faire",
      "d-c7",
      null,
      180,
      "d-p4",
    ),
    task(
      "d-t6",
      "Mettre à jour le portfolio",
      addDays(today, 2),
      "basse",
      "a_faire",
      null,
      null,
      300,
    ),
    task(
      "d-t7",
      "Transmettre les pièces au comptable",
      addDays(today, 3),
      "moyenne",
      "a_faire",
      "d-c6",
      null,
      60,
    ),
    task(
      "d-t8",
      "Déclaration URSSAF du trimestre",
      addDays(today, 5),
      "haute",
      "a_faire",
      null,
      null,
      45,
    ),
    task(
      "d-t9",
      "Relire le contrat de partenariat",
      addDays(today, 6),
      "moyenne",
      "a_faire",
      "d-c4",
      null,
      90,
    ),
    task(
      "d-t10",
      "Rédiger l'étude de cas Atelier Marchand",
      addDays(today, 11),
      "basse",
      "a_faire",
      "d-c1",
      null,
      420,
      "d-p1",
    ),
    task("d-t11", "Sauvegarder les fichiers sources", null, "basse", "a_faire", null, null, 30),
    task(
      "d-t12",
      "Valider le bon à tirer",
      subDays(today, 2),
      "haute",
      "terminee",
      "d-c3",
      null,
      null,
      "d-p3",
    ),
    task("d-t13", "Envoyer les vœux aux clients", subDays(today, 8), "basse", "terminee", null),
    task("d-t14", "Réserver le stand du salon", subDays(today, 15), "moyenne", "terminee", null),
  ];

  const profile: Profile = {
    id: U,
    first_name: "Camille",
    last_name: "Fournier",
    business_name: "Camille Fournier — Design graphique",
    email: "camille@exemple.fr",
    weekly_capacity_hours: 35,
    created_at: iso(subDays(now, 430)),
    updated_at: iso(subDays(now, 30)),
  };

  const tx = (
    id: string,
    label: string,
    amount: number,
    direction: Transaction["direction"],
    category: Transaction["category"],
    daysAgo: number,
    contact_id: string | null,
    payment_method: string | null = "Virement",
    projet: string | null = null,
  ): Transaction => ({
    id,
    workspace_id: U,
    created_by: U,
    updated_by: U,
    direction,
    amount,
    currency: "EUR",
    label,
    description: null,
    category,
    payment_method,
    occurred_on: day(subDays(today, daysAgo)),
    contact_id,
    project_id: projet,
    created_at: iso(subDays(now, daysAgo)),
    updated_at: iso(subDays(now, daysAgo)),
  });

  const transactions: Transaction[] = [
    // Ancrées sur aujourd'hui : sans elles, le mois en cours serait vide
    // du 1er au 3 du mois, et la carte Trésorerie afficherait 0 €.
    tx("d-x0a", "Acompte Vélo Cité", 900, "recu", "prestation", 0, "d-c7", "Virement", "d-p4"),
    tx("d-x0b", "Hébergement du site", 24, "paye", "abonnement", 0, null, "Carte"),
    tx("d-x0c", "Vente de templates", 140, "recu", "vente", 1, null, "Stripe"),

    tx(
      "d-x1",
      "Acompte identité visuelle",
      1200,
      "recu",
      "prestation",
      2,
      "d-c1",
      "Virement",
      "d-p1",
    ),
    tx("d-x2", "Abonnement suite créative", 71.9, "paye", "abonnement", 4, null, "Carte"),
    tx("d-x3", "Solde refonte de site", 2400, "recu", "prestation", 9, "d-c5"),
    tx("d-x4", "Impression des cartes", 189.5, "paye", "fourniture", 12, "d-c3"),
    tx("d-x5", "Cotisation URSSAF", 640, "paye", "impot", 21, null),
    tx("d-x6", "Vente de templates", 320, "recu", "vente", 26, null, "Stripe"),
    tx("d-x7", "Train salon professionnel", 96.4, "paye", "deplacement", 33, null, "Carte"),
    tx("d-x8", "Facture étiquettes", 850, "recu", "prestation", 41, "d-c8"),

    // Les mois précédents, pour que la courbe de trésorerie ait de la matière.
    // Le mois à −3 est volontairement déficitaire : le graphique doit aussi
    // savoir montrer un solde négatif.
    tx(
      "d-x9",
      "Refonte carte — Boulangerie",
      1450,
      "recu",
      "prestation",
      52,
      "d-c5",
      "Virement",
      "d-p5",
    ),
    tx("d-x10", "Abonnement suite créative", 71.9, "paye", "abonnement", 55, null, "Carte"),
    tx("d-x11", "Papier et façonnage", 310, "paye", "fourniture", 61, "d-c9"),
    tx("d-x12", "Vente de templates", 180, "recu", "vente", 68, null, "Stripe"),

    tx("d-x13", "Acompte étiquettes", 700, "recu", "prestation", 80, "d-c8", "Virement", "d-p3"),
    tx("d-x14", "Cotisation URSSAF", 980, "paye", "impot", 84, null),
    tx("d-x15", "Renouvellement licences", 540, "paye", "abonnement", 88, null, "Carte"),
    tx("d-x16", "Location de studio", 620, "paye", "autre", 92, null),

    tx("d-x17", "Solde identité visuelle", 2100, "recu", "prestation", 108, "d-c1"),
    tx("d-x18", "Abonnement suite créative", 71.9, "paye", "abonnement", 112, null, "Carte"),
    tx("d-x19", "Déplacement client", 143.2, "paye", "deplacement", 119, "d-c8", "Carte"),

    tx("d-x20", "Prestation conseil", 1350, "recu", "prestation", 140, "d-c4"),
    tx("d-x21", "Vente de templates", 260, "recu", "vente", 146, null, "Stripe"),
    tx("d-x22", "Matériel informatique", 890, "paye", "fourniture", 152, null, "Carte"),

    tx("d-x23", "Facture janvier", 1750, "recu", "prestation", 168, "d-c1"),
    tx("d-x24", "Cotisation URSSAF", 720, "paye", "impot", 172, null),
  ];

  /* ── Projets ───────────────────────────────────────────────────────────── */

  const projet = (
    id: string,
    name: string,
    contact_id: string | null,
    status: Project["status"],
    color: number,
    debutIlYA: number | null,
    echeanceDans: number | null,
    budget_ht: number | null,
    description: string | null = null,
  ): Project => ({
    id,
    workspace_id: U,
    created_by: U,
    updated_by: U,
    name,
    description,
    contact_id,
    status,
    color,
    starts_on: debutIlYA === null ? null : day(subDays(today, debutIlYA)),
    due_on: echeanceDans === null ? null : day(addDays(today, echeanceDans)),
    completed_on: status === "termine" ? day(subDays(today, 6)) : null,
    budget_ht,
    created_at: iso(subDays(now, (debutIlYA ?? 20) + 3)),
    updated_at: iso(subDays(now, 2)),
  });

  const projects: Project[] = [
    // Volontairement tendu : l'échéance est proche et le reste à faire lourd.
    // C'est l'état que la fiche projet doit savoir signaler.
    projet(
      "d-p1",
      "Identité visuelle — Atelier Marchand",
      "d-c1",
      "en_cours",
      0,
      24,
      9,
      3300,
      "Logo, papeterie et charte. Restitution prévue en fin de mois.",
    ),
    projet("d-p2", "Refonte du site — Boulangerie Roussel", "d-c5", "en_cours", 1, 40, 34, 2900),
    projet(
      "d-p3",
      "Étiquettes — Domaine des Ormes",
      "d-c8",
      "en_pause",
      5,
      55,
      null,
      1400,
      "En attente du retour du client sur les trois pistes.",
    ),
    projet(
      "d-p4",
      "Signalétique — Vélo Cité",
      "d-c7",
      "prospect",
      2,
      null,
      60,
      2200,
      "Devis en préparation.",
    ),
    projet("d-p5", "Carte de printemps — Roussel", "d-c5", "termine", 3, 120, -6, 1450),
  ];

  return { profile, contacts, events, tasks, transactions, projects };
}

/* ── Magasin ─────────────────────────────────────────────────────────────── */

let state: DemoState | null = null;

function persist() {
  if (!state) return;
  try {
    window.sessionStorage.setItem(SNAPSHOT, JSON.stringify(state));
  } catch {
    /* quota atteint ou stockage bloqué : on reste en mémoire */
  }
}

function getState(): DemoState {
  if (state) return state;
  try {
    const raw = window.sessionStorage.getItem(SNAPSHOT);
    if (raw) {
      state = JSON.parse(raw) as DemoState;
      return state;
    }
  } catch {
    /* instantané illisible : on repart du jeu initial */
  }
  state = seed();
  persist();
  return state;
}

const byUpdatedDesc = (a: { updated_at: string }, b: { updated_at: string }) =>
  b.updated_at.localeCompare(a.updated_at);

/** Les mêmes tris que l'API (`orderBy` dans `src/server/tables.ts`), pour que la démo se comporte à l'identique. */
function sorted<T extends DemoTable>(table: T, s: DemoState) {
  if (table === "contacts") return [...s.contacts].sort(byUpdatedDesc);
  if (table === "events")
    return [...s.events].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  if (table === "transactions")
    return [...s.transactions].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));
  if (table === "projects") return [...s.projects].sort(ordreProjets);
  return [...s.tasks].sort((a, b) =>
    (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31"),
  );
}

type Row = Contact | EventRow | Task | Transaction | Project;
type RowOf = {
  contacts: Contact;
  events: EventRow;
  tasks: Task;
  transactions: Transaction;
  projects: Project;
};

const DEFAULTS: Record<DemoTable, () => Record<string, unknown>> = {
  contacts: () => ({
    first_name: "",
    last_name: "",
    company: null,
    job_title: null,
    email: null,
    phone: null,
    address: null,
    website: null,
    category: "autre",
    tags: [],
    notes: null,
  }),
  events: () => ({
    description: null,
    all_day: false,
    location: null,
    type: "rdv_client",
    contact_id: null,
  }),
  tasks: () => ({
    description: null,
    due_date: null,
    priority: "moyenne",
    status: "a_faire",
    contact_id: null,
    position: 0,
    completed_at: null,
  }),
  transactions: () => ({
    direction: "recu",
    amount: 0,
    currency: "EUR",
    label: "",
    description: null,
    category: "autre",
    payment_method: null,
    occurred_on: day(new Date()),
    contact_id: null,
    project_id: null,
  }),
  projects: () => ({
    description: null,
    contact_id: null,
    status: "en_cours",
    color: 0,
    starts_on: null,
    due_on: null,
    completed_on: null,
    budget_ht: null,
  }),
};

export const demoDb = {
  profile(): Profile {
    return getState().profile;
  },

  updateProfile(values: Record<string, unknown>) {
    const s = getState();
    s.profile = { ...s.profile, ...values, updated_at: iso(new Date()) } as Profile;
    persist();
  },

  list<K extends DemoTable>(table: K): RowOf[K][] {
    return sorted(table, getState()) as RowOf[K][];
  },

  find<K extends DemoTable>(table: K, id: string): RowOf[K] | null {
    const rows = getState()[table] as Row[];
    return (rows.find((r) => r.id === id) ?? null) as RowOf[K] | null;
  },

  insert(table: DemoTable, values: Record<string, unknown>) {
    const s = getState();
    const now = iso(new Date());
    const row = {
      ...DEFAULTS[table](),
      ...values,
      id: newId(),
      workspace_id: U,
      created_by: U,
      updated_by: U,
      created_at: now,
      updated_at: now,
    };
    (s[table] as Row[]).unshift(row as Row);
    persist();
    return row as Record<string, unknown> & { id: string };
  },

  update(table: DemoTable, id: string, values: Record<string, unknown>) {
    const s = getState();
    const rows = s[table] as Row[];
    const i = rows.findIndex((r) => r.id === id);
    if (i === -1) return;
    rows[i] = { ...rows[i], ...values, updated_at: iso(new Date()) } as Row;
    persist();
  },

  remove(table: DemoTable, id: string) {
    const s = getState();
    const rows = s[table] as Row[];
    const i = rows.findIndex((r) => r.id === id);
    if (i !== -1) {
      rows.splice(i, 1);
      // Comme le serveur : les fiches liées restent, déliées.
      const lien = table === "contacts" ? "contact_id" : table === "projects" ? "project_id" : null;
      if (lien) {
        for (const autres of [s.projects, s.events, s.tasks, s.transactions] as unknown as Record<
          string,
          unknown
        >[][]) {
          autres.forEach((r, j) => {
            if (r[lien] === id) autres[j] = { ...r, [lien]: null };
          });
        }
      }
      persist();
    }
  },
};
