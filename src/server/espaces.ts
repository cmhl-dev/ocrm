/**
 * Espaces de travail : un espace personnel par compte, et des espaces d'équipe
 * partagés entre plusieurs membres.
 *
 * Rôles :
 * - propriétaire : gère l'espace, ses membres, ses invitations, voit les finances ;
 * - membre       : lit et modifie les données (hors finances) ;
 * - lecteur      : consulte seulement.
 *
 * Règle invariante : un espace d'équipe qui a des membres garde au moins un
 * propriétaire. Un espace personnel n'a qu'un membre, son titulaire.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";

import { publier } from "./bus";
import { db, now, transaction } from "./db";
import { ForbiddenError, NotFoundError, ValidationError, type Ctx, type Role } from "./tables";

export const ROLES: readonly Role[] = ["proprietaire", "membre", "lecteur"];
export const EN_TETE_ESPACE = "x-ocrm-espace";
export const EN_TETE_ONGLET = "x-ocrm-onglet";
const INVITATION_JOURS = 7;

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

export type EspaceInfo = {
  id: string;
  name: string;
  kind: "personnel" | "equipe";
  role: Role;
  members: number;
};

/* ── Lecture ─────────────────────────────────────────────────────────────── */

export function listEspaces(userId: string): EspaceInfo[] {
  return db()
    .prepare(
      `SELECT w.id, w.name, w.kind, m.role,
              (SELECT COUNT(*) FROM memberships x WHERE x.workspace_id = w.id) AS members
       FROM memberships m JOIN workspaces w ON w.id = m.workspace_id
       WHERE m.user_id = ?
       ORDER BY w.kind = 'personnel' DESC, w.name COLLATE NOCASE`,
    )
    .all(userId) as EspaceInfo[];
}

export function roleDans(userId: string, workspaceId: string): Role | null {
  const row = db()
    .prepare("SELECT role FROM memberships WHERE workspace_id = ? AND user_id = ?")
    .get(workspaceId, userId) as { role: Role } | undefined;
  return row?.role ?? null;
}

function espacePersonnel(userId: string): string | null {
  const row = db()
    .prepare(
      `SELECT w.id FROM workspaces w JOIN memberships m ON m.workspace_id = w.id
       WHERE m.user_id = ? AND w.kind = 'personnel' LIMIT 1`,
    )
    .get(userId) as { id: string } | undefined;
  return row?.id ?? null;
}

/**
 * Contexte d'une requête : l'espace demandé par l'en-tête `X-OCRM-Espace`
 * (l'espace personnel à défaut), à condition d'en être membre.
 */
export function contexte(userId: string, request: Request): Ctx {
  const demande = request.headers.get(EN_TETE_ESPACE)?.trim();
  const workspaceId = demande || espacePersonnel(userId);
  if (!workspaceId) throw new NotFoundError("Aucun espace pour ce compte.");
  const role = roleDans(userId, workspaceId);
  // 404 plutôt que 403 : on ne confirme pas l'existence d'un espace étranger.
  if (!role) throw new NotFoundError("Espace introuvable.");
  const onglet = request.headers.get(EN_TETE_ONGLET)?.slice(0, 40) || undefined;
  return { userId, workspaceId, role, onglet };
}

/** Contexte d'un espace précis (routes /espaces/:id/…). */
export function contexteEspace(userId: string, workspaceId: string): Ctx {
  const role = roleDans(userId, workspaceId);
  if (!role) throw new NotFoundError("Espace introuvable.");
  return { userId, workspaceId, role };
}

const exigerProprietaire = (ctx: Ctx) => {
  if (ctx.role !== "proprietaire") {
    throw new ForbiddenError("Seul un propriétaire de l'espace peut faire cela.");
  }
};

const kindDe = (workspaceId: string) =>
  (
    db().prepare("SELECT kind FROM workspaces WHERE id = ?").get(workspaceId) as
      { kind: "personnel" | "equipe" } | undefined
  )?.kind;

const exigerEquipe = (workspaceId: string) => {
  if (kindDe(workspaceId) !== "equipe") {
    throw new ValidationError("Cette action ne concerne que les espaces d'équipe.");
  }
};

const nomValide = (nom: unknown) => {
  if (typeof nom !== "string" || !nom.trim()) throw new ValidationError("Nom d'espace requis.");
  if (nom.trim().length > 80) throw new ValidationError("80 caractères maximum.");
  return nom.trim();
};

const roleValide = (role: unknown): Role => {
  if (typeof role !== "string" || !ROLES.includes(role as Role)) {
    throw new ValidationError("Rôle inconnu (propriétaire, membre ou lecteur).");
  }
  return role as Role;
};

const nbProprietaires = (workspaceId: string) =>
  (
    db()
      .prepare(
        "SELECT COUNT(*) AS n FROM memberships WHERE workspace_id = ? AND role = 'proprietaire'",
      )
      .get(workspaceId) as { n: number }
  ).n;

const nbMembres = (workspaceId: string) =>
  (
    db()
      .prepare("SELECT COUNT(*) AS n FROM memberships WHERE workspace_id = ?")
      .get(workspaceId) as {
      n: number;
    }
  ).n;

/* ── Création, renommage, suppression ────────────────────────────────────── */

/** Crée l'espace personnel d'un nouveau compte (appelé dans la transaction d'inscription). */
export function creerEspacePersonnel(userId: string) {
  const t = now();
  const id = randomUUID();
  db()
    .prepare("INSERT INTO workspaces (id, name, kind, created_at) VALUES (?, ?, 'personnel', ?)")
    .run(id, "Espace personnel", t);
  db()
    .prepare(
      "INSERT INTO memberships (workspace_id, user_id, role, joined_at) VALUES (?, ?, 'proprietaire', ?)",
    )
    .run(id, userId, t);
  return id;
}

/** Garde-fous contre un compte qui créerait espaces ou liens à la chaîne. */
const MAX_ESPACES = 50;
const MAX_INVITATIONS = 100;

export function creerEspaceEquipe(userId: string, nom: unknown): EspaceInfo {
  const name = nomValide(nom);
  const { n } = db()
    .prepare(
      `SELECT COUNT(*) AS n FROM memberships m JOIN workspaces w ON w.id = m.workspace_id
       WHERE m.user_id = ? AND m.role = 'proprietaire' AND w.kind = 'equipe'`,
    )
    .get(userId) as { n: number };
  if (n >= MAX_ESPACES) {
    throw new ValidationError(`Vous êtes déjà propriétaire de ${MAX_ESPACES} espaces (maximum).`);
  }
  const id = randomUUID();
  const t = now();
  transaction(() => {
    db()
      .prepare("INSERT INTO workspaces (id, name, kind, created_at) VALUES (?, ?, 'equipe', ?)")
      .run(id, name, t);
    db()
      .prepare(
        "INSERT INTO memberships (workspace_id, user_id, role, joined_at) VALUES (?, ?, 'proprietaire', ?)",
      )
      .run(id, userId, t);
  });
  return { id, name, kind: "equipe", role: "proprietaire", members: 1 };
}

export function renommerEspace(ctx: Ctx, nom: unknown) {
  exigerProprietaire(ctx);
  db().prepare("UPDATE workspaces SET name = ? WHERE id = ?").run(nomValide(nom), ctx.workspaceId);
  publier(ctx.workspaceId, "membres");
}

/** Supprime un espace d'équipe et toutes ses données (propriétaire seulement). */
export function supprimerEspace(ctx: Ctx) {
  exigerProprietaire(ctx);
  exigerEquipe(ctx.workspaceId);
  // Les fiches, adhésions, invitations et jetons suivent par cascade.
  db().prepare("DELETE FROM workspaces WHERE id = ?").run(ctx.workspaceId);
  // Les membres connectés découvrent aussitôt qu'ils n'y ont plus accès.
  publier(ctx.workspaceId, "membres");
}

/* ── Membres ─────────────────────────────────────────────────────────────── */

export function listMembres(ctx: Ctx) {
  return db()
    .prepare(
      `SELECT u.id, u.email, p.first_name, p.last_name, p.weekly_capacity_hours, m.role, m.joined_at
       FROM memberships m JOIN users u ON u.id = m.user_id LEFT JOIN profiles p ON p.id = u.id
       WHERE m.workspace_id = ?
       ORDER BY m.role = 'proprietaire' DESC,
                COALESCE(NULLIF(p.first_name, ''), u.email) COLLATE NOCASE`,
    )
    .all(ctx.workspaceId) as {
    id: string;
    email: string;
    first_name: string | null;
    last_name: string | null;
    weekly_capacity_hours: number | null;
    role: Role;
    joined_at: string;
  }[];
}

export function changerRole(ctx: Ctx, userId: string, role: unknown) {
  exigerProprietaire(ctx);
  exigerEquipe(ctx.workspaceId);
  const nouveau = roleValide(role);
  const actuel = roleDans(userId, ctx.workspaceId);
  if (!actuel) throw new NotFoundError("Membre introuvable.");
  if (
    actuel === "proprietaire" &&
    nouveau !== "proprietaire" &&
    nbProprietaires(ctx.workspaceId) === 1
  ) {
    throw new ValidationError("L'espace doit garder au moins un propriétaire.");
  }
  transaction(() => {
    db()
      .prepare("UPDATE memberships SET role = ? WHERE workspace_id = ? AND user_id = ?")
      .run(nouveau, ctx.workspaceId, userId);
    if (nouveau !== "proprietaire") supprimerSesInvitations(ctx.workspaceId, userId);
  });
  publier(ctx.workspaceId, "membres");
  publier(ctx.workspaceId, "invitations");
}

/**
 * Un lien d'invitation vaut par l'autorité de son auteur : quand celui-ci n'est
 * plus propriétaire, ses liens en attente tombent avec ses droits. Sans cela,
 * un propriétaire écarté reviendrait par un lien qu'il aurait gardé.
 */
function supprimerSesInvitations(workspaceId: string, userId: string) {
  db()
    .prepare(
      "DELETE FROM invitations WHERE workspace_id = ? AND created_by = ? AND used_at IS NULL",
    )
    .run(workspaceId, userId);
}

/**
 * Retire un membre (propriétaire) ou quitte l'espace (soi-même). Ses tâches et
 * rendez-vous redeviennent non attribués, ses jetons d'agent pour cet espace et
 * ses liens d'invitation en attente sont révoqués.
 *
 * Le dernier membre ne peut pas « quitter » : son départ effacerait l'espace
 * et toutes ses données. Il doit passer par la suppression de l'espace, qui
 * redemande le mot de passe (`supprimerEspace`).
 */
export function retirerMembre(ctx: Ctx, userId: string) {
  exigerEquipe(ctx.workspaceId);
  if (userId !== ctx.userId) exigerProprietaire(ctx);
  const role = roleDans(userId, ctx.workspaceId);
  if (!role) throw new NotFoundError("Membre introuvable.");
  if (nbMembres(ctx.workspaceId) === 1) {
    throw new ValidationError(
      "Vous êtes le dernier membre : quitter l'espace l'effacerait. Utilisez « Supprimer l'espace ».",
    );
  }
  if (role === "proprietaire" && nbProprietaires(ctx.workspaceId) === 1) {
    throw new ValidationError(
      "Vous êtes le seul propriétaire : nommez-en un autre avant de quitter l'espace.",
    );
  }
  transaction(() => {
    for (const table of ["tasks", "events"]) {
      db()
        .prepare(
          `UPDATE ${table} SET assigned_to = NULL WHERE workspace_id = ? AND assigned_to = ?`,
        )
        .run(ctx.workspaceId, userId);
    }
    db()
      .prepare("DELETE FROM api_tokens WHERE workspace_id = ? AND user_id = ?")
      .run(ctx.workspaceId, userId);
    supprimerSesInvitations(ctx.workspaceId, userId);
    db()
      .prepare("DELETE FROM memberships WHERE workspace_id = ? AND user_id = ?")
      .run(ctx.workspaceId, userId);
  });
  // Ses tâches et rendez-vous ont été désattribués.
  for (const sujet of ["membres", "invitations", "tasks", "events"] as const) {
    publier(ctx.workspaceId, sujet);
  }
}

/* ── Invitations ─────────────────────────────────────────────────────────── */

export function creerInvitation(ctx: Ctx, role: unknown) {
  exigerProprietaire(ctx);
  exigerEquipe(ctx.workspaceId);
  const r = roleValide(role ?? "membre");
  if (listInvitations(ctx).length >= MAX_INVITATIONS) {
    throw new ValidationError(
      `${MAX_INVITATIONS} invitations sont déjà en attente : révoquez-en avant d'en créer.`,
    );
  }
  const token = randomBytes(32).toString("base64url");
  const id = randomUUID();
  const t = new Date();
  const expire = new Date(t.getTime() + INVITATION_JOURS * 86_400_000).toISOString();
  db()
    .prepare(
      `INSERT INTO invitations (id, token_hash, hint, workspace_id, role, created_by, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      sha256(token),
      token.slice(-4),
      ctx.workspaceId,
      r,
      ctx.userId,
      t.toISOString(),
      expire,
    );
  publier(ctx.workspaceId, "invitations");
  return { id, token, role: r, expires_at: expire };
}

/** L'auteur de l'invitation `i` est-il toujours propriétaire de l'espace ? */
const AUTEUR_PROPRIETAIRE = `EXISTS (SELECT 1 FROM memberships a
  WHERE a.workspace_id = i.workspace_id AND a.user_id = i.created_by AND a.role = 'proprietaire')`;

export function listInvitations(ctx: Ctx) {
  exigerProprietaire(ctx);
  return db()
    .prepare(
      `SELECT i.id, i.hint, i.role, i.created_at, i.expires_at FROM invitations i
       WHERE i.workspace_id = ? AND i.used_at IS NULL AND i.expires_at > ?
         AND ${AUTEUR_PROPRIETAIRE}
       ORDER BY i.created_at DESC`,
    )
    .all(ctx.workspaceId, now());
}

export function revoquerInvitation(ctx: Ctx, id: string) {
  exigerProprietaire(ctx);
  const r = db()
    .prepare("DELETE FROM invitations WHERE id = ? AND workspace_id = ? AND used_at IS NULL")
    .run(id, ctx.workspaceId);
  if (r.changes === 0) throw new NotFoundError("Invitation introuvable.");
  publier(ctx.workspaceId, "invitations");
}

type InvitationValide = {
  id: string;
  workspace_id: string;
  role: Role;
  name: string;
  invite_par: string;
};

function invitationValide(token: string): InvitationValide | null {
  if (!token) return null;
  return (
    (db()
      .prepare(
        `SELECT i.id, i.workspace_id, i.role, w.name,
                COALESCE(NULLIF(TRIM(p.first_name || ' ' || p.last_name), ''), u.email, 'Un membre') AS invite_par
         FROM invitations i JOIN workspaces w ON w.id = i.workspace_id
         LEFT JOIN users u ON u.id = i.created_by LEFT JOIN profiles p ON p.id = u.id
         WHERE i.token_hash = ? AND i.used_at IS NULL AND i.expires_at > ?
           AND ${AUTEUR_PROPRIETAIRE}`,
      )
      .get(sha256(token), now()) as InvitationValide | undefined) ?? null
  );
}

/** Aperçu public d'une invitation (page « Rejoindre »), sans rien consommer. */
export function apercuInvitation(token: string) {
  const inv = invitationValide(token);
  if (!inv) throw new NotFoundError("Invitation invalide, expirée ou déjà utilisée.");
  return { espace: inv.name, role: inv.role, invite_par: inv.invite_par };
}

export function invitationExiste(token: string) {
  return invitationValide(token) !== null;
}

/**
 * Fait entrer `userId` dans l'espace de l'invitation, et la consomme.
 *
 * Quelqu'un qui est déjà membre n'y gagne rien : son rôle ne change pas, et le
 * lien reste valable pour la personne à qui il était destiné.
 */
export function accepterInvitation(token: string, userId: string) {
  return transaction(() => {
    const inv = invitationValide(token);
    if (!inv) throw new NotFoundError("Invitation invalide, expirée ou déjà utilisée.");
    if (roleDans(userId, inv.workspace_id)) {
      return { workspace_id: inv.workspace_id, name: inv.name, deja_membre: true };
    }
    db()
      .prepare(
        "INSERT INTO memberships (workspace_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)",
      )
      .run(inv.workspace_id, userId, inv.role, now());
    db()
      .prepare("UPDATE invitations SET used_at = ?, used_by = ? WHERE id = ?")
      .run(now(), userId, inv.id);
    publier(inv.workspace_id, "membres");
    publier(inv.workspace_id, "invitations");
    return { workspace_id: inv.workspace_id, name: inv.name, deja_membre: false };
  });
}

/* ── Suppression d'un compte ─────────────────────────────────────────────── */

/**
 * Prépare la suppression d'un compte : refuse s'il laisserait un espace
 * d'équipe sans propriétaire, puis supprime les espaces dont il est le seul
 * membre (son espace personnel notamment). Les autres adhésions disparaissent
 * avec le compte ; ses fiches dans les espaces d'équipe restent, « créées par
 * un ancien membre ».
 */
export function preparerSuppressionCompte(userId: string) {
  const bloquants = db()
    .prepare(
      `SELECT w.name FROM memberships m JOIN workspaces w ON w.id = m.workspace_id
       WHERE m.user_id = ? AND m.role = 'proprietaire' AND w.kind = 'equipe'
         AND (SELECT COUNT(*) FROM memberships o WHERE o.workspace_id = w.id AND o.role = 'proprietaire') = 1
         AND (SELECT COUNT(*) FROM memberships o WHERE o.workspace_id = w.id) > 1`,
    )
    .all(userId) as { name: string }[];
  if (bloquants.length > 0) {
    throw new ValidationError(
      `Vous êtes le seul propriétaire de : ${bloquants.map((b) => b.name).join(", ")}. ` +
        "Nommez un autre propriétaire avant de supprimer votre compte.",
    );
  }
  const espaces = db()
    .prepare("SELECT workspace_id AS id FROM memberships WHERE user_id = ?")
    .all(userId) as { id: string }[];
  for (const e of espaces) {
    for (const sujet of ["membres", "tasks", "events"] as const) publier(e.id, sujet);
  }
  db()
    .prepare(
      `DELETE FROM workspaces WHERE id IN (
         SELECT m.workspace_id FROM memberships m WHERE m.user_id = ?
           AND (SELECT COUNT(*) FROM memberships o WHERE o.workspace_id = m.workspace_id) = 1)`,
    )
    .run(userId);
}
