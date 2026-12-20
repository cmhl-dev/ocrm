/**
 * Comptes et sessions.
 *
 * - Mots de passe : scrypt (node:crypto), sel aléatoire par compte.
 * - Sessions : jeton aléatoire dans un cookie `HttpOnly`, `SameSite=Lax` ;
 *   seule son empreinte SHA-256 est stockée en base, si bien qu'une copie de la
 *   base ne permet pas d'usurper une session.
 */
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

import { db, now, transaction } from "./db";
import { creerEspacePersonnel, preparerSuppressionCompte, roleDans } from "./espaces";
import type { Role } from "./tables";

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

export const SESSION_COOKIE = "crm_session";
const SESSION_DAYS = 30;
const RESET_MINUTES = 60;

export type SessionUser = { id: string; email: string };

/* ── Mots de passe ───────────────────────────────────────────────────────── */

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

/**
 * Empreinte factice, vérifiée quand l'adresse est inconnue : la réponse prend
 * alors autant de temps que pour un vrai compte, ce qui empêche de deviner
 * quelles adresses sont inscrites en chronométrant la connexion.
 */
let empreinteFactice: Promise<string> | undefined;
export async function verifyDummyPassword(password: string): Promise<false> {
  empreinteFactice ??= hashPassword(randomBytes(16).toString("hex"));
  await verifyPassword(password, await empreinteFactice);
  return false;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, saltB64, keyB64] = stored.split("$");
  if (algo !== "scrypt" || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64");
  const actual = await scryptAsync(password, Buffer.from(saltB64, "base64"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/* ── Comptes ─────────────────────────────────────────────────────────────── */

export function signupEnabled(): boolean {
  const raw = (process.env["SIGNUP_ENABLED"] ?? "true").toLowerCase();
  if (raw === "false" || raw === "0" || raw === "no") {
    // Même fermée, l'inscription reste possible tant qu'aucun compte n'existe :
    // sinon une installation neuve serait inutilisable.
    const { n } = db().prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number };
    return n === 0;
  }
  return true;
}

export function findUserByEmail(email: string) {
  return db()
    .prepare("SELECT id, email, password_hash FROM users WHERE email = ?")
    .get(email.trim()) as { id: string; email: string; password_hash: string } | undefined;
}

export class SignupError extends Error {}

export async function createUser(
  input: {
    email: string;
    password: string;
    first_name?: string;
    last_name?: string;
    business_name?: string;
  },
  /**
   * Contrôles refaits à l'intérieur de la transaction : le hachage du mot de
   * passe prend du temps, et deux inscriptions simultanées pourraient sinon
   * passer toutes deux le contrôle fait avant.
   */
  opts: { checkSignupOpen?: boolean; invitationValide?: () => boolean } = {},
): Promise<SessionUser> {
  const email = input.email.trim().toLowerCase();
  const hash = await hashPassword(input.password);
  const id = randomUUID();
  const t = now();
  transaction(() => {
    // Une invitation valide ouvre la porte même quand les inscriptions sont fermées.
    const invite = opts.invitationValide?.() ?? false;
    if (opts.checkSignupOpen && !invite && !signupEnabled()) {
      throw new SignupError("Les inscriptions sont fermées sur ce serveur.");
    }
    if (findUserByEmail(email)) {
      throw new SignupError("Un compte existe déjà avec cette adresse.");
    }
    db()
      .prepare("INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)")
      .run(id, email, hash, t);
    db()
      .prepare(
        `INSERT INTO profiles (id, first_name, last_name, business_name, email, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        (input.first_name ?? "").trim().slice(0, 60),
        (input.last_name ?? "").trim().slice(0, 60),
        (input.business_name ?? "").trim().slice(0, 80),
        email,
        t,
        t,
      );
    creerEspacePersonnel(id);
  });
  return { id, email };
}

/**
 * Change le mot de passe et ferme tous les accès existants : sessions, liens
 * de réinitialisation en attente et jetons d'agent IA. On change de mot de
 * passe quand on craint que quelqu'un d'autre soit entré : un jeton qu'il
 * aurait créé entre-temps ne doit pas lui laisser une porte ouverte.
 *
 * Renvoie le nombre de jetons d'agent révoqués, pour en informer l'utilisateur.
 */
export async function setPassword(userId: string, password: string): Promise<number> {
  const hash = await hashPassword(password);
  return transaction(() => {
    db().prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hash, userId);
    db().prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
    db().prepare("DELETE FROM password_resets WHERE user_id = ?").run(userId);
    const jetons = db().prepare("DELETE FROM api_tokens WHERE user_id = ?").run(userId);
    return Number(jetons.changes);
  });
}

export function deleteUser(userId: string) {
  transaction(() => {
    // Refuse s'il laisserait une équipe sans propriétaire ; supprime les
    // espaces dont il est le seul membre (son espace personnel notamment).
    preparerSuppressionCompte(userId);
    // Les liens d'invitation qu'il a distribués ne lui survivent pas.
    db().prepare("DELETE FROM invitations WHERE created_by = ? AND used_at IS NULL").run(userId);
    // Les clés étrangères en cascade emportent profil, sessions et adhésions.
    db().prepare("DELETE FROM users WHERE id = ?").run(userId);
  });
}

/* ── Sessions ────────────────────────────────────────────────────────────── */

export function createSession(userId: string): { token: string; maxAge: number } {
  const token = randomBytes(32).toString("base64url");
  const maxAge = SESSION_DAYS * 24 * 3600;
  db()
    .prepare(
      "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
    )
    .run(sha256(token), userId, new Date(Date.now() + maxAge * 1000).toISOString(), now());
  // Ménage opportuniste des sessions expirées.
  db().prepare("DELETE FROM sessions WHERE expires_at < ?").run(now());
  return { token, maxAge };
}

export function destroySession(token: string) {
  db().prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
}

export function userFromToken(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const row = db()
    .prepare(
      `SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(sha256(token), now()) as SessionUser | undefined;
  return row ?? null;
}

/* ── Réinitialisation du mot de passe ────────────────────────────────────── */

/** Crée un lien de réinitialisation à usage unique (valable une heure). */
export function createResetToken(userId: string): string {
  const token = randomBytes(32).toString("base64url");
  db()
    .prepare("INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .run(sha256(token), userId, new Date(Date.now() + RESET_MINUTES * 60_000).toISOString());
  return token;
}

export function consumeResetToken(token: string): string | null {
  const hash = sha256(token);
  const row = db()
    .prepare("SELECT user_id FROM password_resets WHERE token_hash = ? AND expires_at > ?")
    .get(hash, now()) as { user_id: string } | undefined;
  db().prepare("DELETE FROM password_resets WHERE token_hash = ?").run(hash);
  return row?.user_id ?? null;
}

/* ── Jetons d'accès (agents IA) ──────────────────────────────────────────── */

export type TokenScope = "read" | "write";
export type ApiTokenInfo = {
  id: string;
  name: string;
  hint: string;
  scope: TokenScope;
  workspace_id: string;
  workspace_name?: string;
  created_at: string;
  last_used_at: string | null;
};

const TOKEN_PREFIX = "ocrm_";
const MAX_TOKENS_PER_USER = 20;

export function listApiTokens(userId: string): ApiTokenInfo[] {
  return db()
    .prepare(
      `SELECT t.id, t.name, t.hint, t.scope, t.workspace_id, w.name AS workspace_name,
              t.created_at, t.last_used_at
       FROM api_tokens t JOIN workspaces w ON w.id = t.workspace_id
       WHERE t.user_id = ? ORDER BY t.created_at DESC`,
    )
    .all(userId) as ApiTokenInfo[];
}

/**
 * Crée un jeton. Sa valeur complète n'est renvoyée qu'ici, une seule fois :
 * seule son empreinte est conservée, comme pour les sessions.
 */
export function createApiToken(
  userId: string,
  workspaceId: string,
  name: string,
  scope: TokenScope,
): { token: string; info: ApiTokenInfo } | null {
  if (!roleDans(userId, workspaceId)) return null;
  const { n } = db()
    .prepare("SELECT COUNT(*) AS n FROM api_tokens WHERE user_id = ?")
    .get(userId) as { n: number };
  if (n >= MAX_TOKENS_PER_USER) return null;

  const token = TOKEN_PREFIX + randomBytes(32).toString("base64url");
  const info: ApiTokenInfo = {
    id: randomUUID(),
    name: name.trim().slice(0, 80) || "Agent IA",
    hint: token.slice(-4),
    scope,
    workspace_id: workspaceId,
    created_at: now(),
    last_used_at: null,
  };
  db()
    .prepare(
      `INSERT INTO api_tokens (id, user_id, workspace_id, name, token_hash, hint, scope, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      info.id,
      userId,
      workspaceId,
      info.name,
      sha256(token),
      info.hint,
      info.scope,
      info.created_at,
    );
  return { token, info };
}

export function deleteApiToken(userId: string, id: string): boolean {
  const result = db()
    .prepare("DELETE FROM api_tokens WHERE id = ? AND user_id = ?")
    .run(id, userId);
  return result.changes > 0;
}

/**
 * Identifie l'appelant à partir d'un en-tête `Authorization: Bearer …`.
 * Le jeton agit dans son espace, avec le rôle **actuel** de son titulaire :
 * un membre rétrogradé ou retiré voit son agent rétrogradé ou bloqué aussitôt.
 */
export function userFromApiToken(request: Request): {
  user: SessionUser;
  scope: TokenScope;
  workspaceId: string;
  role: Role;
} | null {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  const token = match?.[1];
  if (!token || !token.startsWith(TOKEN_PREFIX)) return null;
  const row = db()
    .prepare(
      `SELECT t.id AS token_id, t.scope, t.workspace_id, m.role, u.id, u.email
       FROM api_tokens t
       JOIN users u ON u.id = t.user_id
       JOIN memberships m ON m.workspace_id = t.workspace_id AND m.user_id = t.user_id
       WHERE t.token_hash = ?`,
    )
    .get(sha256(token)) as
    | {
        token_id: string;
        scope: TokenScope;
        workspace_id: string;
        role: Role;
        id: string;
        email: string;
      }
    | undefined;
  if (!row) return null;
  db().prepare("UPDATE api_tokens SET last_used_at = ? WHERE id = ?").run(now(), row.token_id);
  return {
    user: { id: row.id, email: row.email },
    scope: row.scope,
    workspaceId: row.workspace_id,
    role: row.role,
  };
}

/* ── Cookies ─────────────────────────────────────────────────────────────── */

export function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k !== name) continue;
    try {
      return decodeURIComponent(v.join("="));
    } catch {
      return undefined; // cookie malformé : traité comme absent
    }
  }
  return undefined;
}

function isHttps(request: Request) {
  const forced = process.env["COOKIE_SECURE"];
  if (forced === "true") return true;
  if (forced === "false") return false;
  const proto = request.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0]!.trim() === "https";
  return new URL(request.url).protocol === "https:";
}

export function sessionCookie(request: Request, token: string, maxAge: number) {
  const secure = isHttps(request) ? "; Secure" : "";
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function clearSessionCookie(request: Request) {
  const secure = isHttps(request) ? "; Secure" : "";
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export function currentUser(request: Request): SessionUser | null {
  return userFromToken(readCookie(request, SESSION_COOKIE));
}

/* ── Limitation des tentatives de connexion ──────────────────────────────── */

/**
 * Adresse du client, pour limiter les tentatives par machine.
 *
 * Sans proxy déclaré, c'est l'adresse de la connexion elle-même (fournie par
 * le serveur HTTP sous `request.ip`) : elle ne se falsifie pas, et chaque
 * visiteur a bien son propre compteur.
 *
 * L'en-tête `X-Forwarded-For` n'est cru que derrière un proxy déclaré
 * (`TRUST_PROXY=true`, ce que fait le docker-compose avec Caddy) : sinon
 * n'importe qui pourrait en changer la valeur à chaque essai et échapper à la
 * limite. On prend alors l'entrée la plus à droite, ajoutée par notre proxy.
 * Derrière un proxy non déclaré, tous les visiteurs partagent l'adresse du
 * proxy, donc un même compteur : d'où l'importance de `TRUST_PROXY`.
 */
export function clientIp(request: Request): string {
  const directe = (request as { ip?: unknown }).ip;
  const connexion = typeof directe === "string" && directe ? directe : "inconnue";
  if ((process.env["TRUST_PROXY"] ?? "").toLowerCase() !== "true") return connexion;
  const chaine = request.headers.get("x-forwarded-for");
  const derniere = chaine?.split(",").pop()?.trim();
  return derniere || request.headers.get("x-real-ip") || connexion;
}

const attempts = new Map<string, { count: number; until: number }>();
const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60_000;
let prochainMenage = 0;

/** Renvoie `false` si la clé a dépassé le nombre de tentatives autorisé. */
export function allowAttempt(key: string, max = MAX_ATTEMPTS): boolean {
  const t = Date.now();
  // Ménage périodique : la table ne grossit pas indéfiniment.
  if (t > prochainMenage) {
    for (const [k, e] of attempts) if (e.until < t) attempts.delete(k);
    prochainMenage = t + 60_000;
  }
  const entry = attempts.get(key);
  if (!entry || entry.until < t) {
    attempts.set(key, { count: 1, until: t + WINDOW_MS });
    return true;
  }
  entry.count += 1;
  return entry.count <= max;
}

export function resetAttempts(key: string) {
  attempts.delete(key);
}

/**
 * Compteurs d'échecs : contrairement à `allowAttempt`, on ne compte que ce
 * qui a échoué, et on consulte avant d'agir. Une connexion réussie ne
 * consomme donc rien.
 */
export function tropDEchecs(key: string, max: number): boolean {
  const entry = attempts.get(key);
  return !!entry && entry.until >= Date.now() && entry.count >= max;
}

export function noterEchec(key: string) {
  // `allowAttempt` tient déjà la fenêtre et le ménage : on réutilise son compteur.
  allowAttempt(key, Number.POSITIVE_INFINITY);
}

/** Retire un échec compté d'avance, quand la tentative a finalement réussi. */
export function annulerEchec(key: string) {
  const entry = attempts.get(key);
  if (!entry) return;
  entry.count -= 1;
  if (entry.count <= 0) attempts.delete(key);
}
