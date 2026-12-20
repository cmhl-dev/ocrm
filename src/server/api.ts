/**
 * API HTTP de l'application, montée sous `/api/*` (voir `src/routes/api/$.ts`).
 *
 *   GET    /api/health                    état du serveur (sonde Docker)
 *   GET    /api/auth/session              utilisateur connecté (ou null)
 *   POST   /api/auth/register             création de compte
 *   POST   /api/auth/login                connexion
 *   POST   /api/auth/logout               déconnexion
 *   POST   /api/auth/password             changement (connecté) ou réinitialisation (jeton)
 *   GET    /api/profile                   profil
 *   PATCH  /api/profile                   mise à jour du profil
 *   GET    /api/data/:table               liste
 *   POST   /api/data/:table               création
 *   GET    /api/data/:table/:id           lecture
 *   PATCH  /api/data/:table/:id           modification
 *   DELETE /api/data/:table/:id           suppression
 *   GET    /api/account/export            export JSON complet (RGPD)
 *   POST   /api/account/import            import d'un export JSON
 *   DELETE /api/account                   suppression définitive du compte (mot de passe exigé)
 *   GET    /api/tokens                    jetons d'accès pour agents IA
 *   POST   /api/tokens                    création d'un jeton (valeur montrée une seule fois)
 *   DELETE /api/tokens/:id                révocation d'un jeton
 *   GET    /api/flux                      changements en direct (SSE, voir `flux.ts`)
 *   POST   /api/mcp                       serveur MCP pour agents IA (voir `mcp.ts`)
 *
 *   Espaces d'équipe (voir `espaces.ts`) :
 *   GET    /api/espaces                   mes espaces et mon rôle
 *   POST   /api/espaces                   créer un espace d'équipe
 *   PATCH  /api/espaces/:id               renommer (propriétaire)
 *   DELETE /api/espaces/:id               supprimer (propriétaire, mot de passe exigé)
 *   GET    /api/espaces/:id/membres       membres
 *   PATCH  /api/espaces/:id/membres/:uid  changer un rôle (propriétaire)
 *   DELETE /api/espaces/:id/membres/:uid  retirer un membre, ou quitter l'espace
 *   GET    /api/espaces/:id/invitations   invitations en cours (propriétaire)
 *   POST   /api/espaces/:id/invitations   créer un lien d'invitation (propriétaire)
 *   DELETE /api/espaces/:id/invitations/:iid  révoquer
 *   GET    /api/invitations/:jeton        aperçu public d'une invitation
 *   POST   /api/invitations/:jeton        rejoindre l'espace (connecté)
 *
 * Les routes /data, /account/export et /account/import agissent dans l'espace
 * désigné par l'en-tête `X-OCRM-Espace` (l'espace personnel à défaut).
 *
 * Authentification par cookie de session. Les requêtes qui modifient des
 * données doivent être en JSON et provenir de la même origine (protection
 * CSRF, en plus de `SameSite=Lax`). Seul `/api/mcp` s'authentifie autrement :
 * par jeton `Authorization: Bearer`, que le navigateur n'envoie jamais de lui-même.
 */
import { randomUUID } from "node:crypto";

import {
  allowAttempt,
  annulerEchec,
  clientIp,
  clearSessionCookie,
  consumeResetToken,
  createApiToken,
  createSession,
  createUser,
  currentUser,
  deleteApiToken,
  deleteUser,
  destroySession,
  findUserByEmail,
  listApiTokens,
  noterEchec,
  readCookie,
  resetAttempts,
  SESSION_COOKIE,
  sessionCookie,
  setPassword,
  signupEnabled,
  SignupError,
  tropDEchecs,
  verifyDummyPassword,
  verifyPassword,
  type SessionUser,
} from "./auth";
import { readLimited } from "./corps";
import { db, transaction } from "./db";
import {
  accepterInvitation,
  apercuInvitation,
  changerRole,
  contexte,
  contexteEspace,
  creerEspaceEquipe,
  creerInvitation,
  invitationExiste,
  listEspaces,
  listInvitations,
  listMembres,
  renommerEspace,
  retirerMembre,
  revoquerInvitation,
  supprimerEspace,
} from "./espaces";
import { ouvrirFlux } from "./flux";
import { handleMcp } from "./mcp";
import {
  ForbiddenError,
  voitFinances,
  type Ctx,
  deleteRow,
  getProfile,
  getRow,
  insertRow,
  isTable,
  listRows,
  NotFoundError,
  updateProfile,
  updateRow,
  ValidationError,
  verifierPlace,
  type TableName,
} from "./tables";

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const json = (data: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(data), {
    ...init,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...(init.headers ?? {}),
    },
  });

/** Taille maximale d'un corps de requête : 1 Mo, 20 Mo pour un import. */
const MAX_BODY = 1024 * 1024;
const MAX_IMPORT = 20 * 1024 * 1024;

async function readBody(request: Request, max = MAX_BODY): Promise<Record<string, unknown>> {
  const texte = await readLimited(request, max);
  if (texte === null) throw new HttpError(413, "Requête trop volumineuse.");
  try {
    const body = JSON.parse(texte);
    if (body && typeof body === "object" && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
  } catch {
    /* corps invalide */
  }
  throw new HttpError(400, "Corps de requête JSON invalide.");
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Vérifie le mot de passe du compte connecté, avec limitation des essais. */
async function exigerMotDePasse(user: SessionUser, password: string, message: string) {
  if (!allowAttempt(`mdp|${user.id}`)) {
    throw new HttpError(429, "Trop de tentatives. Réessayez dans quelques minutes.");
  }
  const found = findUserByEmail(user.email);
  if (
    password.length > MAX_PASSWORD ||
    !found ||
    !(await verifyPassword(password, found.password_hash))
  ) {
    throw new HttpError(400, message);
  }
  resetAttempts(`mdp|${user.id}`);
}

/** Refuse les écritures venant d'une autre origine ou hors JSON. */
function checkCsrf(request: Request) {
  if (request.method === "GET" || request.method === "HEAD") return;
  // Type exact : « text/plain; application/json » passerait sans la
  // vérification préalable que le navigateur impose au JSON.
  const type = (request.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (request.method !== "DELETE" && type !== "application/json") {
    throw new HttpError(415, "Contenu JSON attendu.");
  }
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    throw new HttpError(403, "Origine refusée.");
  }
  const origin = request.headers.get("origin");
  if (origin) {
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    let originHost: string;
    try {
      originHost = new URL(origin).host;
    } catch {
      throw new HttpError(403, "Origine refusée.");
    }
    if (host && originHost !== host) throw new HttpError(403, "Origine refusée.");
  }
}

function requireUser(request: Request): SessionUser {
  const user = currentUser(request);
  if (!user) throw new HttpError(401, "Non connecté.");
  return user;
}

const MIN_PASSWORD = 8;
/** Au-delà, hacher coûterait de la mémoire sans rien apporter à la sécurité. */
const MAX_PASSWORD = 1024;
const MAX_EMAIL = 320;

function exigerNouveauMotDePasse(password: string) {
  if (password.length < MIN_PASSWORD)
    throw new HttpError(400, `Mot de passe trop court (${MIN_PASSWORD} caractères minimum).`);
  if (password.length > MAX_PASSWORD)
    throw new HttpError(400, `Mot de passe trop long (${MAX_PASSWORD} caractères maximum).`);
}

/* ── Export / import ─────────────────────────────────────────────────────── */

const EXPORT_TABLES = [
  ["contacts", "contacts"],
  ["projects", "projets"],
  ["events", "evenements"],
  ["tasks", "taches"],
  ["transactions", "operations"],
] as const;

function exportAccount(user: SessionUser, ctx: Ctx) {
  const result: Record<string, unknown> = {
    exporte_le: new Date().toISOString(),
    profil: getProfile(user.id),
    compte: { id: user.id, email: user.email },
    espace: ctx.workspaceId,
  };
  for (const [table, key] of EXPORT_TABLES) {
    // Les finances ne sortent que pour qui a le droit de les voir.
    if (table === "transactions" && !voitFinances(ctx)) continue;
    result[key] = listRows(table, ctx);
  }
  return result;
}

/** Nombre maximal de fiches dans un même import. */
const MAX_IMPORT_ROWS = 20_000;

/**
 * Importe un export (de cette application ou de l'ancienne version
 * hébergée). Les identifiants sont régénérés et les liens entre fiches
 * recâblés, si bien qu'un même fichier peut être importé sans conflit.
 *
 * Rien n'est écrasé : les fiches sont ajoutées, et le profil n'est complété
 * que là où il est encore vide. Une seule fiche invalide annule tout l'import,
 * avec un message qui dit laquelle.
 */
function importAccount(user: SessionUser, ctx: Ctx, data: Record<string, unknown>) {
  const ids = new Map<string, string>();
  const remap = (v: unknown) => (typeof v === "string" ? (ids.get(v) ?? null) : null);
  const counts: Record<string, number> = {};

  const total = EXPORT_TABLES.reduce(
    (n, [, key]) => n + (Array.isArray(data[key]) ? (data[key] as unknown[]).length : 0),
    0,
  );
  if (total > MAX_IMPORT_ROWS) {
    throw new HttpError(413, `Import limité à ${MAX_IMPORT_ROWS} fiches (${total} reçues).`);
  }

  for (const [table, key] of EXPORT_TABLES) {
    const rows = data[key];
    if (Array.isArray(rows) && rows.length > 0) verifierPlace(table, ctx, rows.length);
  }

  transaction(() => {
    const profil = data["profil"];
    const actuel = getProfile(user.id) ?? {};
    if (profil && typeof profil === "object") {
      const p = profil as Record<string, unknown>;
      const complements: Record<string, unknown> = {};
      for (const champ of ["first_name", "last_name", "business_name"]) {
        if (!actuel[champ] && typeof p[champ] === "string" && p[champ]) {
          complements[champ] = p[champ];
        }
      }
      updateProfile(user.id, complements);
    }

    for (const [table, key] of EXPORT_TABLES) {
      const rows = data[key];
      if (!Array.isArray(rows)) continue;
      counts[key] = 0;
      for (const [index, raw] of rows.entries()) {
        if (!raw || typeof raw !== "object") continue;
        const row = { ...(raw as Record<string, unknown>) };
        const oldId = typeof row["id"] === "string" ? row["id"] : undefined;
        if ("contact_id" in row) row["contact_id"] = remap(row["contact_id"]);
        if ("project_id" in row) row["project_id"] = remap(row["project_id"]);
        // Les responsables d'un autre espace n'ont pas de sens ici.
        delete row["assigned_to"];
        const newId = randomUUID();
        try {
          insertRow(table as TableName, ctx, row, {
            id: newId,
            reprise: true,
            created_at: typeof row["created_at"] === "string" ? row["created_at"] : undefined,
            updated_at: typeof row["updated_at"] === "string" ? row["updated_at"] : undefined,
          });
        } catch (e) {
          if (e instanceof ValidationError) {
            throw new ValidationError(`${key}, fiche n° ${index + 1} : ${e.message}`);
          }
          if (e instanceof ForbiddenError && table === "transactions") {
            throw new ForbiddenError(
              "Le fichier contient des opérations financières : seul un propriétaire de l'espace peut les importer.",
            );
          }
          throw e;
        }
        if (oldId) ids.set(oldId, newId);
        counts[key]! += 1;
      }
    }
  });
  return counts;
}

/* ── Routeur ─────────────────────────────────────────────────────────────── */

async function route(request: Request, segments: string[]): Promise<Response> {
  const method = request.method.toUpperCase();
  const [a, b, c] = segments;

  if (a === "health" && (method === "GET" || method === "HEAD")) {
    db().prepare("SELECT 1").get();
    return json({ ok: true });
  }

  // Agents IA : authentifiés par jeton, pas par cookie — la protection CSRF,
  // qui vise les cookies envoyés d'office par le navigateur, ne s'applique pas.
  if (a === "mcp" && !b) return handleMcp(request);

  checkCsrf(request);

  /* Authentification */
  if (a === "auth") {
    if (b === "session" && method === "GET") {
      return json({ user: currentUser(request), signupEnabled: signupEnabled() });
    }

    if (b === "register" && method === "POST") {
      const body = await readBody(request);
      // Une invitation d'équipe valide permet de s'inscrire même serveur fermé.
      const invitation = str(body["invitation"]);
      const invite = invitation ? invitationExiste(invitation) : false;
      if (!invite && !signupEnabled())
        throw new HttpError(403, "Les inscriptions sont fermées sur ce serveur.");
      const email = str(body["email"]).trim();
      const password = str(body["password"]);
      if (email.length > MAX_EMAIL || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        throw new HttpError(400, "Adresse e-mail invalide.");
      exigerNouveauMotDePasse(password);
      if (!allowAttempt(`inscription|${clientIp(request)}`, 20)) {
        throw new HttpError(429, "Trop de tentatives. Réessayez dans quelques minutes.");
      }
      let user: SessionUser;
      try {
        user = await createUser(
          {
            email,
            password,
            first_name: str(body["first_name"]),
            last_name: str(body["last_name"]),
            business_name: str(body["business_name"]),
          },
          { checkSignupOpen: true, invitationValide: () => invitationExiste(invitation) },
        );
      } catch (e) {
        if (e instanceof SignupError) throw new HttpError(409, e.message);
        throw e;
      }
      let rejoint: ReturnType<typeof accepterInvitation> | null = null;
      try {
        if (invite) rejoint = accepterInvitation(invitation, user.id);
      } catch (e) {
        // Lien révoqué ou consommé pendant le hachage : le compte, lui, existe.
        // Répondre par une erreur laisserait croire que l'inscription a échoué.
        if (!(e instanceof NotFoundError)) throw e;
      }
      const { token, maxAge } = createSession(user.id);
      return json(
        { user, espace: rejoint },
        { status: 201, headers: { "set-cookie": sessionCookie(request, token, maxAge) } },
      );
    }

    if (b === "login" && method === "POST") {
      const body = await readBody(request);
      const email = str(body["email"]).trim().toLowerCase();
      const password = str(body["password"]);
      // Une adresse ou un mot de passe démesuré ne correspond à aucun compte :
      // inutile de les hacher ou de les garder dans les compteurs ci-dessous.
      if (email.length > MAX_EMAIL || password.length > MAX_PASSWORD) {
        throw new HttpError(401, "Adresse e-mail ou mot de passe incorrect.");
      }
      // Seuls les échecs comptent, sur trois compteurs :
      // - par compte ET par machine (10) : celui qui se trompe est freiné, sans
      //   que n'importe qui puisse verrouiller le compte d'un autre depuis
      //   une autre adresse ;
      // - par machine (50) : freine l'essai d'un mot de passe sur beaucoup de comptes ;
      // - par compte, toutes machines confondues (100) : garde-fou contre une
      //   attaque répartie sur de nombreuses adresses.
      const ip = clientIp(request);
      const parCouple = `connexion|${email}|${ip}`;
      const parMachine = `connexion-ip|${ip}`;
      const parCompte = `connexion-compte|${email}`;
      if (
        tropDEchecs(parCouple, 10) ||
        tropDEchecs(parMachine, 50) ||
        tropDEchecs(parCompte, 100)
      ) {
        throw new HttpError(429, "Trop de tentatives. Réessayez dans quelques minutes.");
      }
      // L'échec est compté AVANT la vérification, qui prend du temps : sinon
      // des centaines d'essais envoyés ensemble passeraient tous le contrôle
      // ci-dessus avant que le premier ne soit compté.
      const compteurs = [parCouple, parMachine, parCompte];
      for (const cle of compteurs) noterEchec(cle);
      const found = findUserByEmail(email);
      const ok = found
        ? await verifyPassword(password, found.password_hash)
        : await verifyDummyPassword(password);
      if (!found || !ok) {
        throw new HttpError(401, "Adresse e-mail ou mot de passe incorrect.");
      }
      for (const cle of compteurs) annulerEchec(cle);
      resetAttempts(parCouple);
      const { token, maxAge } = createSession(found.id);
      return json(
        { user: { id: found.id, email: found.email } },
        { headers: { "set-cookie": sessionCookie(request, token, maxAge) } },
      );
    }

    if (b === "logout" && method === "POST") {
      const token = readCookie(request, SESSION_COOKIE);
      if (token) destroySession(token);
      return json({ ok: true }, { headers: { "set-cookie": clearSessionCookie(request) } });
    }

    if (b === "password" && method === "POST") {
      const body = await readBody(request);
      const password = str(body["password"]);
      exigerNouveauMotDePasse(password);

      // Réinitialisation par lien (généré par l'administrateur).
      const resetToken = str(body["token"]);
      if (resetToken) {
        const userId = consumeResetToken(resetToken);
        if (!userId) throw new HttpError(400, "Lien invalide ou expiré.");
        const jetons = await setPassword(userId, password);
        return json({ ok: true, jetons_revoques: jetons });
      }

      // Changement depuis le profil : l'ancien mot de passe est exigé.
      const user = requireUser(request);
      await exigerMotDePasse(user, str(body["current_password"]), "Mot de passe actuel incorrect.");
      const jetons = await setPassword(user.id, password);
      const { token, maxAge } = createSession(user.id);
      return json(
        { ok: true, jetons_revoques: jetons },
        { headers: { "set-cookie": sessionCookie(request, token, maxAge) } },
      );
    }
  }

  /* Invitations : aperçu public, adhésion une fois connecté */
  if (a === "invitations" && b && !c) {
    if (method === "GET") return json(apercuInvitation(b));
    if (method === "POST") {
      const invite = requireUser(request);
      return json(accepterInvitation(b, invite.id));
    }
  }

  const user = requireUser(request);

  /* Changements en direct. `EventSource` ne sait pas envoyer d'en-têtes :
     l'espace et l'onglet passent par l'adresse (ce ne sont pas des secrets). */
  if (a === "flux" && !b && method === "GET") {
    const { searchParams } = new URL(request.url);
    const espace = searchParams.get("espace");
    const ctx = espace ? contexteEspace(user.id, espace) : contexte(user.id, request);
    const onglet = searchParams.get("onglet")?.slice(0, 40) || undefined;
    const flux = ouvrirFlux(request, user, readCookie(request, SESSION_COOKIE), { ...ctx, onglet });
    if (!flux) throw new HttpError(429, "Trop de fenêtres ouvertes sur ce compte.");
    return flux;
  }

  /* Espaces d'équipe */
  if (a === "espaces") {
    if (!b) {
      if (method === "GET") return json(listEspaces(user.id));
      if (method === "POST") {
        const body = await readBody(request);
        return json(creerEspaceEquipe(user.id, body["name"]), { status: 201 });
      }
    } else {
      const ctx = contexteEspace(user.id, b);
      const [, , , d] = segments;
      if (!c) {
        if (method === "PATCH") {
          renommerEspace(ctx, (await readBody(request))["name"]);
          return json({ ok: true });
        }
        if (method === "DELETE") {
          const body = await readBody(request);
          await exigerMotDePasse(user, str(body["password"]), "Mot de passe incorrect.");
          supprimerEspace(ctx);
          return json({ ok: true });
        }
      }
      if (c === "membres") {
        if (!d && method === "GET") return json(listMembres(ctx));
        if (d && method === "PATCH") {
          changerRole(ctx, d, (await readBody(request))["role"]);
          return json({ ok: true });
        }
        if (d && method === "DELETE") {
          retirerMembre(ctx, d);
          return json({ ok: true });
        }
      }
      if (c === "invitations") {
        if (!d && method === "GET") return json(listInvitations(ctx));
        if (!d && method === "POST") {
          const body = await readBody(request);
          return json(creerInvitation(ctx, body["role"]), { status: 201 });
        }
        if (d && method === "DELETE") {
          revoquerInvitation(ctx, d);
          return json({ ok: true });
        }
      }
    }
  }

  /* Profil */
  if (a === "profile" && !b) {
    if (method === "GET") return json(getProfile(user.id));
    if (method === "PATCH") return json(updateProfile(user.id, await readBody(request)));
  }

  /* Données métier */
  if (a === "data" && b && isTable(b)) {
    const ctx = contexte(user.id, request);
    if (!c) {
      if (method === "GET") return json(listRows(b, ctx));
      if (method === "POST")
        return json(insertRow(b, ctx, await readBody(request)), { status: 201 });
    } else {
      if (method === "GET") {
        const row = getRow(b, ctx, c);
        return row ? json(row) : json(null, { status: 404 });
      }
      if (method === "PATCH") return json(updateRow(b, ctx, c, await readBody(request)));
      if (method === "DELETE") {
        deleteRow(b, ctx, c);
        return json({ ok: true });
      }
    }
  }

  /* Compte */
  if (a === "account") {
    if (b === "export" && method === "GET") {
      return json(exportAccount(user, contexte(user.id, request)));
    }
    if (b === "import" && method === "POST") {
      const ctx = contexte(user.id, request);
      return json({ imported: importAccount(user, ctx, await readBody(request, MAX_IMPORT)) });
    }
    if (!b && method === "DELETE") {
      // Geste irréversible : le mot de passe est redemandé, pour qu'une
      // session laissée ouverte ne suffise pas à tout effacer.
      const body = await readBody(request);
      await exigerMotDePasse(user, str(body["password"]), "Mot de passe incorrect.");
      deleteUser(user.id);
      return json({ ok: true }, { headers: { "set-cookie": clearSessionCookie(request) } });
    }
  }

  /* Jetons d'accès pour agents IA */
  if (a === "tokens") {
    if (!b && method === "GET") return json(listApiTokens(user.id));
    if (!b && method === "POST") {
      const body = await readBody(request);
      const scope = body["scope"] === "read" ? "read" : "write";
      // Un jeton agit dans un espace : celui demandé, sinon l'espace actif.
      const espace = str(body["workspace_id"]) || contexte(user.id, request).workspaceId;
      const created = createApiToken(user.id, espace, str(body["name"]), scope);
      if (!created) {
        throw new HttpError(400, "Espace inconnu, ou nombre maximal de jetons atteint (20).");
      }
      return json(created, { status: 201 });
    }
    if (b && !c && method === "DELETE") {
      if (!deleteApiToken(user.id, b)) throw new HttpError(404, "Jeton introuvable.");
      return json({ ok: true });
    }
  }

  throw new HttpError(404, "Route inconnue.");
}

export async function handleApi(request: Request): Promise<Response> {
  try {
    const { pathname } = new URL(request.url);
    let segments: string[];
    try {
      segments = pathname
        .replace(/^\/api\/?/, "")
        .split("/")
        .filter(Boolean)
        .map(decodeURIComponent);
    } catch {
      throw new HttpError(400, "Adresse invalide.");
    }
    return await route(request, segments);
  } catch (e) {
    if (
      e instanceof HttpError ||
      e instanceof ValidationError ||
      e instanceof NotFoundError ||
      e instanceof ForbiddenError
    ) {
      return json({ error: e.message }, { status: e.status });
    }
    console.error("[api]", e);
    return json({ error: "Erreur interne du serveur." }, { status: 500 });
  }
}
