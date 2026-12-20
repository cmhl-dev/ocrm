/**
 * Accès générique aux tables métier, toujours restreint à l'espace actif
 * (personnel ou d'équipe) et au rôle qu'on y tient : c'est ici, et nulle part
 * ailleurs, que se décide qui voit et modifie quoi. L'API et le serveur MCP
 * passent tous deux par ces fonctions.
 *
 * Chaque table déclare ses colonnes modifiables et leur type. Tout le reste
 * (id, espace, auteurs, horodatages, colonnes inconnues) est ignoré à l'écriture.
 */
import { randomUUID } from "node:crypto";

import { publier } from "./bus";
import { db, now } from "./db";

export type Role = "proprietaire" | "membre" | "lecteur";

/** Qui agit, dans quel espace, avec quel rôle. */
export type Ctx = {
  userId: string;
  workspaceId: string;
  role: Role;
  /** Onglet à l'origine de la requête : il n'a pas besoin d'être averti (voir `bus.ts`). */
  onglet?: string | undefined;
};

/** Les finances (opérations, budgets) sont réservées aux propriétaires. */
export const voitFinances = (ctx: Ctx) => ctx.role === "proprietaire";
export const peutModifier = (ctx: Ctx) => ctx.role !== "lecteur";

export type ColType =
  /** `format: "devise"` : code ISO 4217 sur trois lettres, mis en majuscules. */
  | { kind: "text"; nullable?: boolean; max?: number; format?: "devise" }
  | { kind: "enum"; values: readonly string[] }
  | { kind: "int"; nullable?: boolean; min?: number; max?: number }
  /** `decimales` : arrondi à l'enregistrement (2 pour un montant). */
  | { kind: "real"; nullable?: boolean; min?: number; max?: number; decimales?: number }
  | { kind: "bool" }
  | { kind: "tags" }
  /** Jour calendaire, AAAA-MM-JJ. */
  | { kind: "date"; nullable?: boolean }
  /** Instant précis ; normalisé en ISO 8601 UTC (`toISOString`). */
  | { kind: "datetime"; nullable?: boolean }
  | { kind: "ref"; table: "contacts" | "projects" }
  /** Membre de l'espace (responsable d'une tâche ou d'un rendez-vous). */
  | { kind: "member" };

export type TableDef = {
  columns: Record<string, ColType>;
  /** Colonnes obligatoires à la création. */
  required: string[];
  /** Valeurs par défaut calculées à la création. */
  defaults?: () => Record<string, unknown>;
  orderBy: string;
};

const text = (max = 10_000, nullable = true): ColType => ({ kind: "text", nullable, max });
const DEVISE_PAR_DEFAUT = "EUR";
const ref = (table: "contacts" | "projects"): ColType => ({ kind: "ref", table });
const date = (nullable = true): ColType => ({ kind: "date", nullable });
const datetime = (nullable = true): ColType => ({ kind: "datetime", nullable });

/**
 * Date du jour dans le fuseau du serveur (variable `TZ`, Europe/Paris dans
 * l'image Docker) : c'est elle qui fixe « aujourd'hui », « en retard »…
 */
export function jourLocal(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Instant (ISO UTC) du début du jour local `jour` (AAAA-MM-JJ), décalé de `plus` jours. */
export function debutDuJour(jour: string, plus = 0): string {
  const [a, m, j] = jour.split("-").map(Number) as [number, number, number];
  return new Date(a, m - 1, j + plus).toISOString();
}

const estJourValide = (v: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [a, m, j] = v.split("-").map(Number) as [number, number, number];
  const d = new Date(Date.UTC(a, m - 1, j));
  return d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === j;
};

/** Accès aux dictionnaires de colonnes sans hériter de `constructor`, `toString`… */
const propre = <T>(obj: Record<string, T>, cle: string): T | undefined =>
  Object.hasOwn(obj, cle) ? obj[cle] : undefined;

export const TABLES = {
  contacts: {
    columns: {
      first_name: text(200, false),
      last_name: text(200, false),
      company: text(200),
      job_title: text(200),
      email: text(320),
      phone: text(50),
      address: text(500),
      website: text(500),
      category: {
        kind: "enum",
        values: ["client", "prospect", "fournisseur", "partenaire", "autre"],
      },
      tags: { kind: "tags" },
      notes: text(),
    },
    required: [],
    orderBy: "updated_at DESC",
  },
  projects: {
    columns: {
      name: text(200, false),
      description: text(),
      contact_id: ref("contacts"),
      status: {
        kind: "enum",
        values: ["prospect", "en_cours", "en_pause", "termine", "abandonne"],
      },
      color: { kind: "int", min: 0, max: 5 },
      starts_on: date(),
      due_on: date(),
      completed_on: date(),
      budget_ht: { kind: "real", nullable: true, min: 0, max: 1_000_000_000, decimales: 2 },
    },
    required: ["name"],
    orderBy: "due_on IS NULL, due_on ASC",
  },
  events: {
    columns: {
      title: text(300, false),
      description: text(),
      starts_at: datetime(false),
      ends_at: datetime(false),
      all_day: { kind: "bool" },
      location: text(500),
      type: { kind: "enum", values: ["rdv_client", "reunion", "appel", "tache_bloquee", "perso"] },
      status: { kind: "enum", values: ["confirme", "a_confirmer", "annule"] },
      contact_id: ref("contacts"),
      project_id: ref("projects"),
      assigned_to: { kind: "member" },
    },
    required: ["title", "starts_at", "ends_at"],
    orderBy: "starts_at ASC",
  },
  tasks: {
    columns: {
      title: text(300, false),
      description: text(),
      due_date: date(),
      priority: { kind: "enum", values: ["basse", "moyenne", "haute"] },
      status: { kind: "enum", values: ["a_faire", "en_cours", "en_attente", "terminee"] },
      position: { kind: "real" },
      estimated_minutes: { kind: "int", nullable: true, min: 1, max: 100_000 },
      contact_id: ref("contacts"),
      project_id: ref("projects"),
      assigned_to: { kind: "member" },
      completed_at: datetime(),
    },
    required: ["title"],
    orderBy: "due_date IS NULL, due_date ASC",
  },
  transactions: {
    columns: {
      direction: { kind: "enum", values: ["recu", "paye"] },
      amount: { kind: "real", min: 0, max: 1_000_000_000, decimales: 2 },
      currency: { kind: "text", nullable: false, max: 3, format: "devise" },
      label: text(300, false),
      description: text(),
      category: {
        kind: "enum",
        values: [
          "vente",
          "prestation",
          "abonnement",
          "fourniture",
          "deplacement",
          "impot",
          "salaire",
          "autre",
        ],
      },
      payment_method: text(100),
      occurred_on: date(false),
      contact_id: ref("contacts"),
      project_id: ref("projects"),
    },
    required: ["label", "occurred_on"],
    defaults: () => ({ occurred_on: jourLocal() }),
    orderBy: "occurred_on DESC, created_at DESC",
  },
} satisfies Record<string, TableDef>;

export type TableName = keyof typeof TABLES;

export const isTable = (name: string): name is TableName => Object.hasOwn(TABLES, name);

export class ValidationError extends Error {
  status = 400;
}

export class NotFoundError extends Error {
  status = 404;
}

export class ForbiddenError extends Error {
  status = 403;
}

/** Contrôle d'accès par table : lecture seule pour un lecteur, finances aux propriétaires. */
function acces(table: TableName, ctx: Ctx, ecriture: boolean) {
  if (table === "transactions" && !voitFinances(ctx)) {
    throw new ForbiddenError("Les finances de cet espace sont réservées à ses propriétaires.");
  }
  if (ecriture && !peutModifier(ctx)) {
    throw new ForbiddenError("Vous avez un accès en lecture seule à cet espace.");
  }
}

function coerce(
  ctx: Ctx | null,
  column: string,
  type: ColType,
  value: unknown,
): string | number | null {
  const bad = (why: string) => new ValidationError(`Champ « ${column} » invalide : ${why}`);
  if (value === null || value === undefined || value === "") {
    // Texte non nul : vide plutôt qu'absent. Les champs réellement
    // obligatoires (titre, libellé…) sont contrôlés par `required`.
    // Champs obligatoires laissés vides : "" ici, puis la valeur par défaut ou
    // le contrôle `required` prend le relais avec un message clair.
    // Une devise absente vaut l'euro : une chaîne vide ferait échouer
    // l'affichage des montants (Intl.NumberFormat refuse un code vide).
    if (type.kind === "text" && type.format === "devise") return DEVISE_PAR_DEFAUT;
    if (
      (type.kind === "text" || type.kind === "date" || type.kind === "datetime") &&
      !type.nullable
    ) {
      return "";
    }
    if (type.kind === "tags") return "[]";
    if (type.kind === "bool") return 0;
    if (
      ((type.kind === "text" ||
        type.kind === "int" ||
        type.kind === "real" ||
        type.kind === "date" ||
        type.kind === "datetime") &&
        type.nullable) ||
      type.kind === "ref" ||
      type.kind === "member"
    )
      return null;
    throw bad("valeur requise");
  }
  switch (type.kind) {
    case "text": {
      if (typeof value !== "string") throw bad("texte attendu");
      // Un octet nul (collage depuis un PDF, par exemple) couperait le texte en base.
      value = value.replaceAll("\0", "");
      if (typeof value !== "string") throw bad("texte attendu");
      // Refuser plutôt que tronquer : une note coupée en silence est une perte.
      if (type.max && value.length > type.max) throw bad(`${type.max} caractères maximum`);
      if (type.format === "devise") {
        // Tout autre chose qu'un code à trois lettres fait planter le formatage
        // des montants côté navigateur : on le refuse à l'entrée.
        if (!/^[A-Za-z]{3}$/.test(value)) {
          throw bad("code de devise sur trois lettres attendu (ex. EUR)");
        }
        return value.toUpperCase();
      }
      return value;
    }
    case "enum": {
      if (typeof value !== "string" || !type.values.includes(value)) throw bad("valeur inconnue");
      return value;
    }
    case "int":
    case "real": {
      // `Number()` accepterait " ", [5] ou "0x10" : on n'admet qu'un nombre écrit en clair.
      const ecrit = typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value.trim());
      const n = typeof value === "number" ? value : ecrit ? Number(value) : NaN;
      if (!Number.isFinite(n)) throw bad("nombre attendu");
      const echelle = type.kind === "int" ? 1 : type.decimales ? 10 ** type.decimales : 0;
      const r = echelle ? Math.round(n * echelle) / echelle : n;
      if (!Number.isFinite(r)) throw bad("nombre trop grand");
      if (type.min !== undefined && r < type.min) throw bad(`minimum ${type.min}`);
      if (type.max !== undefined && r > type.max) throw bad(`maximum ${type.max}`);
      return r;
    }
    case "bool": {
      // `"false"` est une chaîne non vide : sans ce contrôle, elle vaudrait vrai.
      if (value === true || value === 1 || value === "true" || value === "1") return 1;
      if (value === false || value === 0 || value === "false" || value === "0") return 0;
      throw bad("vrai ou faux attendu");
    }
    case "tags": {
      if (!Array.isArray(value) || !value.every((t) => typeof t === "string")) {
        throw bad("liste de textes attendue");
      }
      const tags = [...new Set(value.map((t: string) => t.trim()).filter(Boolean))];
      if (tags.length > 100) throw bad("100 étiquettes maximum");
      if (tags.some((t) => t.length > 50)) throw bad("50 caractères maximum par étiquette");
      return JSON.stringify(tags);
    }
    case "date": {
      if (typeof value !== "string" || !estJourValide(value)) throw bad("date AAAA-MM-JJ attendue");
      return value;
    }
    case "datetime": {
      const d = typeof value === "string" ? new Date(value) : null;
      // Le jour est contrôlé à part : `Date` transforme un 30 février en 2 mars.
      if (!d || Number.isNaN(d.getTime()) || !estJourValide((value as string).slice(0, 10))) {
        throw bad("date et heure ISO 8601 attendues (ex. 2026-12-24T09:30:00+01:00)");
      }
      // Tout est stocké en UTC : les tris et comparaisons de chaînes restent justes.
      return d.toISOString();
    }
    case "ref": {
      if (typeof value !== "string" || !ctx) throw bad("identifiant attendu");
      // On ne rattache qu'à une fiche du même espace.
      const owned = db()
        .prepare(`SELECT 1 FROM ${type.table} WHERE id = ? AND workspace_id = ?`)
        .get(value, ctx.workspaceId);
      if (!owned) throw bad("élément lié introuvable");
      return value;
    }
    case "member": {
      if (typeof value !== "string" || !ctx) throw bad("identifiant attendu");
      const membre = db()
        .prepare("SELECT 1 FROM memberships WHERE workspace_id = ? AND user_id = ?")
        .get(ctx.workspaceId, value);
      if (!membre) throw bad("ce compte n'est pas membre de l'espace");
      return value;
    }
  }
}

/** Colonnes financières : invisibles et non modifiables sans droit aux finances. */
const COLONNES_FINANCES: Partial<Record<TableName, string[]>> = { projects: ["budget_ht"] };

function clean(
  table: TableName,
  ctx: Ctx,
  values: Record<string, unknown>,
): Record<string, string | number | null> {
  const def: TableDef = TABLES[table];
  const masquees = voitFinances(ctx) ? [] : (COLONNES_FINANCES[table] ?? []);
  const out: Record<string, string | number | null> = {};
  for (const [key, value] of Object.entries(values)) {
    const type = propre(def.columns, key);
    if (!type || value === undefined || masquees.includes(key)) continue;
    out[key] = coerce(ctx, key, type, value);
  }
  return out;
}

/** Titre, nom, libellé… obligatoires : des espaces ne suffisent pas. */
function exigerChamps(requis: string[], data: Record<string, unknown>, tous: boolean) {
  for (const col of requis) {
    if (!tous && !(col in data)) continue;
    const v = data[col];
    if (v === undefined || v === null || (typeof v === "string" && !v.trim())) {
      throw new ValidationError(`Champ « ${col} » requis`);
    }
  }
}

/**
 * Date de fin tenue à jour avec le statut : une tâche terminée a toujours la
 * sienne, une tâche rouverte n'en a plus — que la modification vienne de
 * l'interface, de l'API ou d'un agent. Une date fournie est respectée.
 */
function daterLaFin(
  table: TableName,
  data: Record<string, unknown>,
  actuel: Record<string, unknown> | null,
) {
  const regle =
    table === "tasks"
      ? { fini: "terminee", col: "completed_at", maintenant: now }
      : table === "projects"
        ? { fini: "termine", col: "completed_on", maintenant: () => jourLocal() }
        : null;
  if (!regle || data["status"] === undefined) return;
  if (data["status"] !== regle.fini) data[regle.col] = null;
  else if (!data[regle.col]) data[regle.col] = actuel?.[regle.col] ?? regle.maintenant();
}

/**
 * Règles qui portent sur plusieurs champs à la fois. `touche` : les champs
 * écrits — une fiche ancienne déjà incohérente reste modifiable par ailleurs.
 */
function verifierCoherence(
  table: TableName,
  row: Record<string, unknown>,
  touche: Record<string, unknown>,
) {
  if (
    table === "contacts" &&
    ["first_name", "last_name", "company", "email"].some((c) => c in touche)
  ) {
    const nom = ["first_name", "last_name", "company", "email", "phone"];
    if (!nom.some((c) => typeof row[c] === "string" && (row[c] as string).trim())) {
      throw new ValidationError("Renseignez au moins un nom, une entreprise ou un e-mail.");
    }
  }
  if (table === "projects" && ("starts_on" in touche || "due_on" in touche)) {
    const { starts_on: debut, due_on: fin } = row;
    if (typeof debut === "string" && typeof fin === "string" && debut && fin && fin < debut) {
      throw new ValidationError("L'échéance du projet ne peut pas précéder son début.");
    }
  }
  if (table === "events") {
    const debut = row["starts_at"];
    const fin = row["ends_at"];
    if (typeof debut === "string" && typeof fin === "string" && fin < debut) {
      throw new ValidationError("La fin de l'événement doit suivre son début.");
    }
  }
}

/**
 * Nombre maximal de fiches d'un même type dans un espace (`MAX_FICHES`). Les
 * listes sont chargées en entier : sans plafond, un seul compte pourrait
 * saturer le disque et la mémoire du serveur pour tous les autres.
 */
function maxFiches(): number {
  const n = Number(process.env["MAX_FICHES"]);
  return Number.isInteger(n) && n > 0 ? n : 50_000;
}

/** Refuse d'ajouter `n` fiches si l'espace n'a plus la place. */
export function verifierPlace(table: TableName, ctx: Ctx, n = 1) {
  const max = maxFiches();
  const { total } = db()
    .prepare(`SELECT COUNT(*) AS total FROM ${table} WHERE workspace_id = ?`)
    .get(ctx.workspaceId) as { total: number };
  if (total + n > max) {
    throw new ValidationError(`Limite atteinte : ${max} fiches de ce type par espace.`);
  }
}

/** Traduit une contrainte refusée par SQLite en erreur lisible plutôt qu'en 500. */
function ecrire<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    if (/constraint/i.test(message)) {
      throw new ValidationError("Valeur refusée par la base de données.");
    }
    throw e;
  }
}

/** Remet les colonnes SQLite dans la forme attendue par le front. */
export function decodeRow(table: string, row: Record<string, unknown>, ctx?: Ctx) {
  if (ctx && !voitFinances(ctx)) {
    for (const col of COLONNES_FINANCES[table as TableName] ?? []) row[col] = null;
  }
  if (table === "contacts" && typeof row["tags"] === "string") {
    try {
      row["tags"] = JSON.parse(row["tags"] as string);
    } catch {
      row["tags"] = [];
    }
  }
  if (table === "events") row["all_day"] = row["all_day"] === 1;
  return row;
}

export function listRows(table: TableName, ctx: Ctx) {
  acces(table, ctx, false);
  const def: TableDef = TABLES[table];
  const rows = db()
    .prepare(`SELECT * FROM ${table} WHERE workspace_id = ? ORDER BY ${def.orderBy}`)
    .all(ctx.workspaceId) as Record<string, unknown>[];
  return rows.map((r) => decodeRow(table, r, ctx));
}

/** Colonne de date utilisée par les filtres `from` / `to`. */
export const DATE_COLUMN: Record<TableName, string | null> = {
  contacts: null,
  projects: "due_on",
  events: "starts_at",
  tasks: "due_date",
  transactions: "occurred_on",
};

export type RowQuery = {
  /** Égalité sur des colonnes de type énumération, lien ou booléen. */
  filters?: Record<string, unknown>;
  /** Texte cherché dans toutes les colonnes textuelles. */
  search?: string;
  /** Bornes incluses (AAAA-MM-JJ) sur la colonne de date de la table. */
  from?: string;
  to?: string;
  limit?: number;
};

/** Liste filtrée, pour les agents IA : même cloisonnement que `listRows`. */
export function queryRows(table: TableName, ctx: Ctx, query: RowQuery = {}) {
  acces(table, ctx, false);
  const def: TableDef = TABLES[table];
  const where = ["workspace_id = ?"];
  const params: (string | number)[] = [ctx.workspaceId];

  for (const [col, value] of Object.entries(query.filters ?? {})) {
    const type = propre(def.columns, col);
    if (!type || value === undefined) continue;
    if (!["enum", "ref", "member", "bool"].includes(type.kind)) continue;
    if (value === null) {
      where.push(`${col} IS NULL`);
    } else if (type.kind === "bool") {
      where.push(`${col} = ?`);
      params.push(coerce(ctx, col, type, value) as number);
    } else {
      if (typeof value !== "string") throw new ValidationError(`Filtre « ${col} » invalide`);
      if (type.kind === "enum" && !type.values.includes(value)) {
        throw new ValidationError(
          `Filtre « ${col} » : valeur inconnue (attendu : ${type.values.join(", ")})`,
        );
      }
      where.push(`${col} = ?`);
      params.push(value);
    }
  }

  const search = query.search?.trim();
  if (search) {
    const cols = Object.entries(def.columns)
      .filter(([, t]) => t.kind === "text" || t.kind === "tags")
      .map(([c]) => c);
    const motif = `%${search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    where.push(`(${cols.map((c) => `${c} LIKE ? ESCAPE '\\'`).join(" OR ")})`);
    for (let i = 0; i < cols.length; i++) params.push(motif);
  }

  const dateCol = DATE_COLUMN[table];
  const jour = (v: string, nom: string) => {
    if (!estJourValide(v)) throw new ValidationError(`« ${nom} » doit être une date AAAA-MM-JJ`);
    return v;
  };
  // Les instants (starts_at) sont en UTC : un jour local devient un intervalle
  // d'instants, sans quoi un événement à 0 h 30 tomberait la veille.
  const instant = dateCol ? propre(def.columns, dateCol)?.kind === "datetime" : false;
  if (dateCol && query.from) {
    const j = jour(query.from, "from");
    where.push(instant ? `${dateCol} >= ?` : `${dateCol} >= ?`);
    params.push(instant ? debutDuJour(j) : j);
  }
  if (dateCol && query.to) {
    const j = jour(query.to, "to");
    where.push(instant ? `${dateCol} < ?` : `${dateCol} <= ?`);
    params.push(instant ? debutDuJour(j, 1) : j);
  }

  const limit = Math.min(Math.max(Math.round(Number(query.limit) || 100), 1), 500);
  const rows = db()
    .prepare(`SELECT * FROM ${table} WHERE ${where.join(" AND ")} ORDER BY ${def.orderBy} LIMIT ?`)
    .all(...params, limit + 1) as Record<string, unknown>[];
  const truncated = rows.length > limit;
  return { items: rows.slice(0, limit).map((r) => decodeRow(table, r, ctx)), truncated };
}

export function getRow(table: TableName, ctx: Ctx, id: string) {
  acces(table, ctx, false);
  const row = db()
    .prepare(`SELECT * FROM ${table} WHERE id = ? AND workspace_id = ?`)
    .get(id, ctx.workspaceId) as Record<string, unknown> | undefined;
  return row ? decodeRow(table, row, ctx) : null;
}

export function insertRow(
  table: TableName,
  ctx: Ctx,
  values: Record<string, unknown>,
  opts: {
    id?: string;
    created_at?: string | undefined;
    updated_at?: string | undefined;
    /** Reprise d'un export : on accepte les fiches anciennes telles qu'elles étaient. */
    reprise?: boolean;
  } = {},
) {
  acces(table, ctx, true);
  // Un import vérifie la place une fois pour toutes, avant de commencer.
  if (!opts.reprise) verifierPlace(table, ctx);
  const def: TableDef = TABLES[table];
  const defaults = def.defaults?.() ?? {};
  const data: Record<string, unknown> = { ...defaults, ...clean(table, ctx, values) };
  // Une valeur vide ne doit pas effacer une valeur par défaut (date du jour…).
  for (const [col, valeur] of Object.entries(defaults)) {
    if (data[col] === "" || data[col] === null) data[col] = valeur;
  }
  exigerChamps(def.required, data, true);
  if (!opts.reprise) {
    if (table === "contacts") verifierCoherence(table, data, { first_name: true });
    else verifierCoherence(table, data, data);
    daterLaFin(table, data, null);
  } else if (table === "events") verifierCoherence(table, data, data);
  const t = now();
  const instant = (v: string | undefined) => {
    const d = v && estJourValide(v.slice(0, 10)) ? new Date(v) : null;
    return d && !Number.isNaN(d.getTime()) ? d.toISOString() : t;
  };
  const row: Record<string, unknown> = {
    ...data,
    id: opts.id ?? randomUUID(),
    workspace_id: ctx.workspaceId,
    created_by: ctx.userId,
    updated_by: ctx.userId,
    created_at: instant(opts.created_at),
    updated_at: instant(opts.updated_at),
  };
  const cols = Object.keys(row);
  ecrire(() =>
    db()
      .prepare(
        `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
      )
      .run(...(Object.values(row) as (string | number | null)[])),
  );
  publier(ctx.workspaceId, table, ctx.onglet);
  return getRow(table, ctx, row["id"] as string);
}

export function updateRow(table: TableName, ctx: Ctx, id: string, values: Record<string, unknown>) {
  acces(table, ctx, true);
  const def: TableDef = TABLES[table];
  const data = clean(table, ctx, values);
  // Une modification ne peut pas vider un champ obligatoire (titre, dates…).
  exigerChamps(def.required, data, false);
  if (Object.keys(data).length > 0) {
    const actuel = getRow(table, ctx, id);
    if (!actuel) throw new NotFoundError("Élément introuvable");
    verifierCoherence(table, { ...actuel, ...data }, data);
    daterLaFin(table, data, actuel);
    const cols = Object.keys(data);
    const result = ecrire(() =>
      db()
        .prepare(
          `UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(", ")}, updated_at = ?,
             updated_by = ? WHERE id = ? AND workspace_id = ?`,
        )
        .run(...Object.values(data), now(), ctx.userId, id, ctx.workspaceId),
    );
    if (result.changes === 0) throw new NotFoundError("Élément introuvable");
    publier(ctx.workspaceId, table, ctx.onglet);
  }
  const row = getRow(table, ctx, id);
  if (!row) throw new NotFoundError("Élément introuvable");
  return row;
}

export function deleteRow(table: TableName, ctx: Ctx, id: string) {
  acces(table, ctx, true);
  const result = db()
    .prepare(`DELETE FROM ${table} WHERE id = ? AND workspace_id = ?`)
    .run(id, ctx.workspaceId);
  if (result.changes === 0) throw new NotFoundError("Élément introuvable");
  publier(ctx.workspaceId, table, ctx.onglet);
}

/* ── Profil ──────────────────────────────────────────────────────────────── */

export function getProfile(userId: string) {
  return (
    (db().prepare("SELECT * FROM profiles WHERE id = ?").get(userId) as
      Record<string, unknown> | undefined) ?? null
  );
}

export function updateProfile(userId: string, values: Record<string, unknown>) {
  const allowed: Record<string, ColType> = {
    first_name: text(60, false),
    last_name: text(60, false),
    business_name: text(80, false),
    weekly_capacity_hours: { kind: "int", min: 1, max: 90 },
  };
  const data: Record<string, string | number | null> = {};
  for (const [k, v] of Object.entries(values)) {
    const type = propre(allowed, k);
    if (type && v !== undefined) data[k] = coerce(null, k, type, v);
  }
  const cols = Object.keys(data);
  if (cols.length > 0) {
    db()
      .prepare(
        `UPDATE profiles SET ${cols.map((c) => `${c} = ?`).join(", ")}, updated_at = ? WHERE id = ?`,
      )
      .run(...Object.values(data), now(), userId);
    // Nom et capacité sont affichés aux collègues.
    const espaces = db()
      .prepare("SELECT workspace_id AS id FROM memberships WHERE user_id = ?")
      .all(userId) as { id: string }[];
    for (const e of espaces) publier(e.id, "membres");
  }
  return getProfile(userId);
}
