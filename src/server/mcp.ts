/**
 * Serveur MCP (Model Context Protocol) intégré : `POST /api/mcp`.
 *
 * Il permet à un agent IA (Claude Code, Claude Desktop, tout client MCP) de
 * lire et de gérer le CRM au nom d'un utilisateur, avec les mêmes règles que
 * l'interface : chaque appel est cloisonné au compte du jeton présenté.
 *
 * Transport « Streamable HTTP » en mode sans état : chaque requête JSON-RPC
 * reçoit une réponse JSON, sans session ni flux SSE. Authentification par
 * jeton d'accès personnel (`Authorization: Bearer ocrm_…`), créé dans
 * « Mon profil ». Le jeton agit dans **un** espace (personnel ou d'équipe),
 * avec le rôle actuel de son titulaire : un lecteur ou un jeton en lecture
 * seule ne voit que les outils de lecture, et seuls les propriétaires voient
 * les outils financiers.
 *
 * Les outils sont générés depuis `TABLES` : une colonne ajoutée là-bas apparaît
 * ici sans autre modification.
 */
import {
  allowAttempt,
  clientIp,
  userFromApiToken,
  type SessionUser,
  type TokenScope,
} from "./auth";
import { readLimited } from "./corps";
import { db, now } from "./db";
import { listMembres } from "./espaces";
import {
  ForbiddenError,
  peutModifier,
  voitFinances,
  type Ctx,
  DATE_COLUMN,
  debutDuJour,
  jourLocal,
  deleteRow,
  getProfile,
  getRow,
  insertRow,
  NotFoundError,
  queryRows,
  TABLES,
  updateRow,
  ValidationError,
  type ColType,
  type TableDef,
  type TableName,
} from "./tables";

const SERVER_INFO = { name: "ocrm", title: "OCRM", version: "1.0.0" };

/** Versions du protocole acceptées, de la plus récente à la plus ancienne. */
const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const FALLBACK_VERSION = "2025-06-18";

const INSTRUCTIONS = `OCRM est un mini-CRM pour indépendants et petites équipes : contacts, projets, agenda (events), tâches (tasks) et finances (transactions). Le jeton utilisé agit dans un seul espace (personnel ou d'équipe), indiqué par get_overview avec votre rôle.

- Commencez par get_overview pour situer le compte (date du jour, retards, rendez-vous, trésorerie).
- Les identifiants (id, contact_id, project_id) sont des UUID : retrouvez-les avec les outils list_* avant de créer un lien, de modifier ou de supprimer.
- Dates : AAAA-MM-JJ pour les jours (due_date, occurred_on, starts_on, due_on) ; ISO 8601 avec fuseau (ex. 2026-12-24T09:30:00+01:00) pour starts_at / ends_at / completed_at. Les instants sont renvoyés en UTC (suffixe Z) ; « today » et les filtres from/to suivent le fuseau du serveur, indiqué par get_overview.
- Montants en euros, nombres décimaux positifs ; le sens est donné par direction (recu / paye).
- Une suppression est définitive : confirmez auprès de l'utilisateur avant d'appeler un outil delete_*.
- Dans un espace d'équipe, assigned_to désigne le responsable d'une tâche ou d'un rendez-vous : un id de list_members. « Mes tâches » = assigned_to égal à votre id (account.id).
- Les finances (transactions, budgets) ne sont visibles que des propriétaires de l'espace.`;

/* ── Description des tables pour les agents ──────────────────────────────── */

const ENTITES: Record<TableName, { singulier: string; quoi: string; un: string }> = {
  contacts: {
    singulier: "contact",
    quoi: "contacts (clients, prospects, fournisseurs, partenaires)",
    un: "un contact",
  },
  projects: { singulier: "project", quoi: "projets", un: "un projet" },
  events: {
    singulier: "event",
    quoi: "événements de l'agenda (rendez-vous, réunions, appels)",
    un: "un événement d'agenda",
  },
  tasks: { singulier: "task", quoi: "tâches", un: "une tâche" },
  transactions: {
    singulier: "transaction",
    quoi: "opérations financières (sommes reçues ou payées)",
    un: "une opération financière",
  },
};

const DOCS: Partial<Record<TableName, Record<string, string>>> = {
  contacts: {
    category: "Catégorie du contact.",
    tags: "Étiquettes libres.",
    notes: "Notes libres sur le contact.",
  },
  projects: {
    status: "Avancement du projet.",
    color: "Couleur d'affichage : index de 0 à 5.",
    starts_on: "Date de début, AAAA-MM-JJ.",
    due_on: "Échéance, AAAA-MM-JJ.",
    completed_on: "Date de clôture, AAAA-MM-JJ. Suit le statut (aujourd'hui par défaut).",
    budget_ht: "Budget hors taxes, en euros (propriétaires de l'espace seulement).",
  },
  events: {
    starts_at: "Début, ISO 8601 avec fuseau (ex. 2026-12-24T09:30:00+01:00).",
    ends_at: "Fin, ISO 8601 avec fuseau. Doit suivre starts_at.",
    all_day: "Vrai pour un événement sur la journée entière.",
    type: "rdv_client = rendez-vous client, reunion, appel, tache_bloquee = créneau de travail réservé, perso.",
    status: "confirme, a_confirmer ou annule.",
  },
  tasks: {
    due_date: "Échéance, AAAA-MM-JJ.",
    status: "a_faire, en_cours, en_attente (bloquée par un tiers) ou terminee.",
    position: "Ordre manuel dans une colonne du kanban.",
    estimated_minutes: "Charge estimée, en minutes.",
    completed_at:
      "Date et heure de fin (ISO 8601). Suit le statut toute seule : ne la renseignez que pour une autre date que maintenant.",
  },
  transactions: {
    direction: "recu = somme encaissée, paye = somme dépensée.",
    amount: "Montant en euros, positif.",
    currency: "Devise ISO sur 3 lettres (EUR par défaut).",
    label: "Libellé de l'opération.",
    payment_method: "Moyen de paiement (virement, carte…).",
    occurred_on: "Date de l'opération, AAAA-MM-JJ (aujourd'hui par défaut).",
  },
};

type JsonSchema = Record<string, unknown>;

function colonneSchema(table: TableName, col: string, type: ColType): JsonSchema {
  const description = DOCS[table]?.[col];
  const avecDoc = (schema: JsonSchema, defaut?: string): JsonSchema => {
    const texte = description ?? defaut;
    return texte ? { ...schema, description: texte } : schema;
  };
  switch (type.kind) {
    case "text":
      return avecDoc({
        type: type.nullable ? ["string", "null"] : "string",
        ...(type.format === "devise" ? { pattern: "^[A-Za-z]{3}$" } : {}),
      });
    case "enum":
      return avecDoc({ type: "string", enum: [...type.values] });
    case "int":
    case "real": {
      const bornes: JsonSchema = {};
      if (type.min !== undefined) bornes["minimum"] = type.min;
      if (type.max !== undefined) bornes["maximum"] = type.max;
      const t = type.kind === "int" ? "integer" : "number";
      return avecDoc({ type: type.nullable ? [t, "null"] : t, ...bornes });
    }
    case "bool":
      return avecDoc({ type: "boolean" });
    case "tags":
      return avecDoc({ type: "array", items: { type: "string" } });
    case "date":
      return avecDoc(
        { type: type.nullable ? ["string", "null"] : "string", format: "date" },
        "Date AAAA-MM-JJ.",
      );
    case "datetime":
      return avecDoc(
        { type: type.nullable ? ["string", "null"] : "string", format: "date-time" },
        "Date et heure ISO 8601 avec fuseau.",
      );
    case "member":
      return avecDoc(
        { type: ["string", "null"] },
        "Responsable : id d'un membre de l'espace (voir list_members), ou null.",
      );
    case "ref":
      return avecDoc(
        { type: ["string", "null"] },
        type.table === "contacts"
          ? "Identifiant (id) du contact lié, ou null pour aucun."
          : "Identifiant (id) du projet lié, ou null pour aucun.",
      );
  }
}

/** L'agent qui appelle : son espace, son rôle actuel, la portée de son jeton. */
type Appelant = { ctx: Ctx; email: string; scope: TokenScope };

type Outil = {
  name: string;
  title: string;
  description: string;
  inputSchema: JsonSchema;
  annotations: Record<string, boolean>;
  ecriture: boolean;
  /** Outil financier : réservé aux propriétaires de l'espace. */
  finances?: boolean;
  executer: (appelant: Appelant, args: Record<string, unknown>) => unknown;
};

/** Écrire suppose un jeton « lecture et écriture » et un rôle qui le permet. */
const peutEcrire = (a: Appelant) => a.scope === "write" && peutModifier(a.ctx);

const objet = (properties: Record<string, JsonSchema>, required: string[] = []): JsonSchema => ({
  type: "object",
  properties,
  ...(required.length ? { required } : {}),
  additionalProperties: false,
});

const texteRequis = (args: Record<string, unknown>, nom: string) => {
  const v = args[nom];
  if (typeof v !== "string" || !v) throw new ValidationError(`Paramètre « ${nom} » requis`);
  return v;
};

function outilsDeTable(table: TableName): Outil[] {
  const def: TableDef = TABLES[table];
  const { singulier, quoi, un } = ENTITES[table];
  const colonnes = Object.fromEntries(
    Object.entries(def.columns).map(([col, type]) => [col, colonneSchema(table, col, type)]),
  );
  const filtres = Object.fromEntries(
    Object.entries(def.columns)
      .filter(([, t]) => ["enum", "ref", "member", "bool"].includes(t.kind))
      .map(([col, type]) => [
        col,
        {
          ...colonneSchema(table, col, type),
          description: `Ne garder que cette valeur de ${col}.`,
        },
      ]),
  );
  const dateCol = DATE_COLUMN[table];
  const sansId = (args: Record<string, unknown>) => {
    const { id: _id, ...reste } = args;
    return reste;
  };

  return [
    {
      name: `list_${table}`,
      title: `Lister les ${quoi.split(" (")[0]}`,
      description: `Liste les ${quoi} du compte, avec recherche et filtres facultatifs. Passez « id » pour lire une seule fiche.`,
      inputSchema: objet({
        id: { type: "string", description: "Identifiant d'une fiche précise." },
        search: {
          type: "string",
          description: "Texte recherché dans tous les champs textuels.",
        },
        ...filtres,
        ...(dateCol
          ? {
              from: {
                type: "string",
                description: `Date minimale (AAAA-MM-JJ, incluse) sur ${dateCol}.`,
              },
              to: {
                type: "string",
                description: `Date maximale (AAAA-MM-JJ, incluse) sur ${dateCol}.`,
              },
            }
          : {}),
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 500,
          description: "Nombre maximal de fiches (100 par défaut).",
        },
      }),
      annotations: { readOnlyHint: true },
      ecriture: false,
      executer(a, args) {
        if (typeof args["id"] === "string" && args["id"]) {
          const fiche = getRow(table, a.ctx, args["id"]);
          if (!fiche) throw new NotFoundError("Fiche introuvable");
          return { count: 1, items: [fiche], truncated: false };
        }
        const { search, from, to, limit, id: _id, ...filters } = args;
        const { items, truncated } = queryRows(table, a.ctx, {
          filters,
          ...(typeof search === "string" ? { search } : {}),
          ...(typeof from === "string" ? { from } : {}),
          ...(typeof to === "string" ? { to } : {}),
          ...(typeof limit === "number" ? { limit } : {}),
        });
        return { count: items.length, items, truncated };
      },
    },
    {
      name: `create_${singulier}`,
      title: `Créer ${un}`,
      description: `Crée ${un}. Renvoie la fiche créée, avec son id.`,
      inputSchema: objet(colonnes, def.required),
      annotations: { readOnlyHint: false, destructiveHint: false },
      ecriture: true,
      executer: (a, args) => insertRow(table, a.ctx, args),
    },
    {
      name: `update_${singulier}`,
      title: `Modifier ${un}`,
      description: `Modifie ${un} : seuls les champs fournis changent. Renvoie la fiche à jour.`,
      inputSchema: objet(
        { id: { type: "string", description: "Identifiant de la fiche à modifier." }, ...colonnes },
        ["id"],
      ),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
      ecriture: true,
      executer: (a, args) => updateRow(table, a.ctx, texteRequis(args, "id"), sansId(args)),
    },
    {
      name: `delete_${singulier}`,
      title: `Supprimer ${un}`,
      description: `Supprime définitivement ${un}. Les fiches qui y étaient liées sont conservées, simplement déliées.`,
      inputSchema: objet(
        { id: { type: "string", description: "Identifiant de la fiche à supprimer." } },
        ["id"],
      ),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
      ecriture: true,
      executer(a, args) {
        deleteRow(table, a.ctx, texteRequis(args, "id"));
        return { deleted: true };
      },
    },
  ];
}

/** Vue d'ensemble de l'espace : l'équivalent du tableau de bord. */
function apercu(a: Appelant) {
  const { ctx } = a;
  const espace = ctx.workspaceId;
  const finances = voitFinances(ctx);
  const conn = db();
  // « Aujourd'hui » au sens du fuseau du serveur, comme le tableau de bord.
  const aujourdhui = jourLocal();
  const mois = aujourdhui.slice(0, 7);
  const tous = (sql: string, ...p: (string | number)[]) =>
    conn.prepare(sql).all(...p) as Record<string, unknown>[];
  const compte = (table: TableName) =>
    (
      conn.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE workspace_id = ?`).get(espace) as {
        n: number;
      }
    ).n;

  const sommes = finances
    ? tous(
        `SELECT direction, COALESCE(SUM(amount), 0) AS total FROM transactions
         WHERE workspace_id = ? AND substr(occurred_on, 1, 7) = ? AND currency IN ('EUR', '')
         GROUP BY direction`,
        espace,
        mois,
      )
    : [];
  const total = (sens: string) =>
    Number(sommes.find((s) => s["direction"] === sens)?.["total"] ?? 0);
  const profil = getProfile(ctx.userId);
  const ws = conn.prepare("SELECT name, kind FROM workspaces WHERE id = ?").get(espace) as {
    name: string;
    kind: string;
  };

  return {
    now: now(),
    today: aujourdhui,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    workspace: { id: espace, name: ws.name, kind: ws.kind, your_role: ctx.role },
    account: {
      id: ctx.userId,
      email: a.email,
      first_name: profil?.["first_name"] ?? "",
      last_name: profil?.["last_name"] ?? "",
      business_name: profil?.["business_name"] ?? "",
      weekly_capacity_hours: profil?.["weekly_capacity_hours"] ?? 35,
    },
    counts: {
      contacts: compte("contacts"),
      projects: compte("projects"),
      events: compte("events"),
      tasks: compte("tasks"),
      ...(finances ? { transactions: compte("transactions") } : {}),
    },
    my_open_tasks: tous(
      `SELECT id, title, due_date, priority, status, contact_id, project_id FROM tasks
       WHERE workspace_id = ? AND assigned_to = ? AND status != 'terminee'
       ORDER BY due_date IS NULL, due_date LIMIT 25`,
      espace,
      ctx.userId,
    ),
    overdue_tasks: tous(
      `SELECT id, title, due_date, priority, status, contact_id, project_id, assigned_to FROM tasks
       WHERE workspace_id = ? AND status != 'terminee' AND due_date IS NOT NULL AND due_date < ?
       ORDER BY due_date LIMIT 25`,
      espace,
      aujourdhui,
    ),
    tasks_due_today: tous(
      `SELECT id, title, priority, status, contact_id, project_id, assigned_to FROM tasks
       WHERE workspace_id = ? AND status != 'terminee' AND due_date = ? LIMIT 25`,
      espace,
      aujourdhui,
    ),
    events_next_7_days: tous(
      `SELECT id, title, starts_at, ends_at, all_day, type, status, location, contact_id, project_id,
              assigned_to
       FROM events
       WHERE workspace_id = ? AND status != 'annule'
         AND starts_at >= ? AND starts_at < ?
       ORDER BY starts_at LIMIT 50`,
      espace,
      debutDuJour(aujourdhui),
      debutDuJour(aujourdhui, 8),
    ).map((e) => ({ ...e, all_day: e["all_day"] === 1 })),
    active_projects: tous(
      `SELECT id, name, status, due_on, ${finances ? "budget_ht, " : ""}contact_id FROM projects
       WHERE workspace_id = ? AND status = 'en_cours' ORDER BY due_on IS NULL, due_on LIMIT 25`,
      espace,
    ),
    ...(finances
      ? {
          cash_this_month: {
            month: mois,
            received: total("recu"),
            paid: total("paye"),
            balance: Math.round((total("recu") - total("paye")) * 100) / 100,
          },
        }
      : {}),
  };
}

const OUTILS: Outil[] = [
  {
    name: "get_overview",
    title: "Vue d'ensemble du compte",
    description:
      "Résumé du compte : date du jour, profil, nombre de fiches, tâches en retard et du jour, rendez-vous des 7 prochains jours, projets en cours, trésorerie du mois. À appeler en premier.",
    inputSchema: objet({}),
    annotations: { readOnlyHint: true },
    ecriture: false,
    executer: (a) => apercu(a),
  },
  {
    name: "list_members",
    title: "Membres de l'espace",
    description:
      "Liste les membres de l'espace (id, nom, e-mail, rôle, capacité hebdomadaire) : les id servent pour assigned_to.",
    inputSchema: objet({}),
    annotations: { readOnlyHint: true },
    ecriture: false,
    executer: (a) =>
      listMembres(a.ctx).map((m) => ({
        id: m.id,
        name: `${m.first_name ?? ""} ${m.last_name ?? ""}`.trim() || m.email,
        email: m.email,
        role: m.role,
        weekly_capacity_hours: m.weekly_capacity_hours,
      })),
  },
  ...(Object.keys(TABLES) as TableName[]).flatMap((table) =>
    outilsDeTable(table).map((o) => ({ ...o, finances: table === "transactions" })),
  ),
];

const outilsVisibles = (a: Appelant) =>
  OUTILS.filter((o) => (peutEcrire(a) || !o.ecriture) && (voitFinances(a.ctx) || !o.finances));

/* ── JSON-RPC ────────────────────────────────────────────────────────────── */

type RpcId = string | number | null;
type RpcMessage = { jsonrpc?: unknown; id?: RpcId; method?: unknown; params?: unknown };

const resultat = (id: RpcId, result: unknown) => ({ jsonrpc: "2.0", id, result });
const erreur = (id: RpcId, code: number, message: string) => ({
  jsonrpc: "2.0",
  id,
  error: { code, message },
});

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });

function appelerOutil(a: Appelant, id: RpcId, params: unknown) {
  const p = (params && typeof params === "object" ? params : {}) as Record<string, unknown>;
  // Un outil invisible pour cet appelant est traité comme inexistant.
  const outil = outilsVisibles(a).find((o) => o.name === p["name"]);
  if (!outil) {
    const existe = OUTILS.some((o) => o.name === p["name"]);
    if (!existe) return erreur(id, -32602, `Outil inconnu : ${String(p["name"])}`);
  }

  const echec = (message: string) =>
    resultat(id, { content: [{ type: "text", text: message }], isError: true });

  if (!outil) {
    const voulu = OUTILS.find((o) => o.name === p["name"])!;
    if (voulu.finances && !voitFinances(a.ctx)) {
      return echec("Les finances de cet espace sont réservées à ses propriétaires.");
    }
    return echec(
      a.scope !== "write"
        ? "Ce jeton est en lecture seule : créez un jeton « lecture et écriture » dans Mon profil pour modifier des données."
        : "Votre rôle dans cet espace est « lecteur » : vous pouvez consulter mais pas modifier.",
    );
  }
  const args = p["arguments"];
  if (args !== undefined && (args === null || typeof args !== "object" || Array.isArray(args))) {
    return erreur(id, -32602, "« arguments » doit être un objet.");
  }
  try {
    const sortie = outil.executer(a, (args ?? {}) as Record<string, unknown>);
    return resultat(id, { content: [{ type: "text", text: JSON.stringify(sortie, null, 2) }] });
  } catch (e) {
    if (e instanceof ValidationError || e instanceof NotFoundError || e instanceof ForbiddenError) {
      return echec(e.message);
    }
    console.error("[mcp]", e);
    return echec("Erreur interne du serveur.");
  }
}

function traiter(a: Appelant, msg: RpcMessage) {
  const id = msg.id ?? null;
  switch (msg.method) {
    case "initialize": {
      const demandee = (msg.params as { protocolVersion?: unknown } | undefined)?.protocolVersion;
      const version =
        typeof demandee === "string" && PROTOCOL_VERSIONS.includes(demandee)
          ? demandee
          : FALLBACK_VERSION;
      return resultat(id, {
        protocolVersion: version,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return resultat(id, {});
    case "tools/list":
      return resultat(id, {
        tools: outilsVisibles(a).map(({ name, title, description, inputSchema, annotations }) => ({
          name,
          title,
          description,
          inputSchema,
          annotations: { title, ...annotations },
        })),
      });
    case "tools/call":
      return appelerOutil(a, id, msg.params);
    default:
      return erreur(id, -32601, `Méthode inconnue : ${String(msg.method)}`);
  }
}

/**
 * Bornes d'un lot JSON-RPC. Les appels s'exécutent l'un après l'autre en
 * bloquant le serveur, et leurs réponses s'accumulent en mémoire : sans limite,
 * un seul jeton en lecture seule suffirait à le figer pour tout le monde.
 */
const MAX_LOT = 20;
const MAX_REPONSES = 10 * 1024 * 1024;

export async function handleMcp(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    // Pas de flux SSE ni de session : seul POST est proposé.
    return json(erreur(null, -32600, "Seule la méthode POST est acceptée."), 405, {
      allow: "POST",
    });
  }

  const auth = userFromApiToken(request);
  if (!auth) {
    if (!allowAttempt(`mcp|${clientIp(request)}`)) {
      return json(erreur(null, -32000, "Trop de tentatives. Réessayez plus tard."), 429);
    }
    return json(
      erreur(
        null,
        -32001,
        "Jeton d'accès absent ou invalide. Créez-en un dans Mon profil → Agents IA.",
      ),
      401,
      { "www-authenticate": 'Bearer realm="OCRM"' },
    );
  }

  const texte = await readLimited(request, 1024 * 1024);
  if (texte === null) return json(erreur(null, -32600, "Requête trop volumineuse."), 413);
  let corps: unknown;
  try {
    corps = JSON.parse(texte);
  } catch {
    return json(erreur(null, -32700, "JSON invalide."), 400);
  }

  const lot = Array.isArray(corps);
  const messages = (lot ? corps : [corps]) as RpcMessage[];
  if (messages.length > MAX_LOT) {
    return json(erreur(null, -32600, `Lot limité à ${MAX_LOT} messages.`), 400);
  }
  const reponses: unknown[] = [];
  let taille = 0;
  for (const msg of messages) {
    if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") {
      reponses.push(erreur(null, -32600, "Requête JSON-RPC invalide."));
      continue;
    }
    // Ni les notifications (sans id) ni les réponses du client n'appellent de retour.
    if (typeof msg.method !== "string" || msg.id === undefined) continue;
    if (taille > MAX_REPONSES) {
      reponses.push(
        erreur(msg.id, -32000, "Réponses trop volumineuses : envoyez cet appel séparément."),
      );
      continue;
    }
    const reponse = traiter(
      {
        ctx: { userId: auth.user.id, workspaceId: auth.workspaceId, role: auth.role },
        email: auth.user.email,
        scope: auth.scope,
      },
      msg,
    );
    if (lot) taille += JSON.stringify(reponse).length;
    reponses.push(reponse);
  }

  if (reponses.length === 0) return new Response(null, { status: 202 });
  return json(lot ? reponses : reponses[0]);
}
