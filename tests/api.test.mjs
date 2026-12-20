/**
 * Tests de bout en bout de l'API, contre le vrai serveur de production.
 *
 *   npm run build && npm test
 *
 * Chaque suite démarre `.output/server/index.mjs` sur un port libre avec une
 * base SQLite temporaire, puis parle HTTP comme le ferait le navigateur.
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Jour local (AAAA-MM-JJ) décalé de `plus` jours : le serveur raisonne dans ce fuseau. */
function jourLocal(plus = 0) {
  const d = new Date();
  d.setDate(d.getDate() + plus);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const entree = path.join(racine, ".output", "server", "index.mjs");

if (!existsSync(entree)) {
  throw new Error("Build introuvable : lancez « npm run build » avant « npm test ».");
}

function portLibre() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

/** Démarre un serveur isolé ; renvoie son adresse et de quoi l'arrêter. */
async function demarrer(env = {}, baseACopier = null) {
  const dossier = mkdtempSync(path.join(tmpdir(), "crm-test-"));
  if (baseACopier) copyFileSync(baseACopier, path.join(dossier, "test.sqlite"));
  const port = await portLibre();
  const base = `http://127.0.0.1:${port}`;
  const proc = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", entree], {
    cwd: racine,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: "127.0.0.1",
      DATABASE_PATH: path.join(dossier, "test.sqlite"),
      SIGNUP_ENABLED: "true",
      ...env,
    },
    stdio: "ignore",
  });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) break;
    } catch {
      /* pas encore prêt */
    }
    await new Promise((r) => setTimeout(r, 100));
    if (i === 99) throw new Error("Le serveur de test n'a pas démarré.");
  }
  return {
    base,
    base_sqlite: path.join(dossier, "test.sqlite"),
    async arreter() {
      proc.kill();
      await new Promise((r) => proc.once("exit", r));
      rmSync(dossier, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    },
  };
}

/** Un « navigateur » minimal : garde le cookie de session entre les appels. */
function client(base) {
  let cookie = "";
  return async function appel(chemin, { method, body, headers = {} } = {}) {
    const res = await fetch(`${base}/api${chemin}`, {
      method: method ?? (body === undefined ? "GET" : "POST"),
      headers: {
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(cookie ? { cookie } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    });
    const recu = res.headers.get("set-cookie");
    if (recu) {
      const [paire] = recu.split(";");
      cookie = paire.endsWith("=") ? "" : paire;
    }
    const texte = await res.text();
    return { status: res.status, data: texte ? JSON.parse(texte) : null, setCookie: recu };
  };
}

describe("API", () => {
  let serveur;
  let lea;
  let marc;

  before(async () => {
    serveur = await demarrer();
    lea = client(serveur.base);
    marc = client(serveur.base);
  });
  after(() => serveur.arreter());

  test("les pages publiques répondent", async () => {
    for (const page of ["/", "/connexion", "/inscription", "/mentions-legales"]) {
      const res = await fetch(serveur.base + page);
      assert.equal(res.status, 200, page);
    }
  });

  test("sans session, les données sont refusées", async () => {
    const anonyme = client(serveur.base);
    assert.equal((await anonyme("/auth/session")).data.user, null);
    assert.equal((await anonyme("/data/contacts")).status, 401);
    assert.equal((await anonyme("/profile")).status, 401);
    assert.equal((await anonyme("/account/export")).status, 401);
  });

  test("inscription : validation, création, doublon", async () => {
    assert.equal(
      (await lea("/auth/register", { body: { email: "pas-un-email", password: "motdepasse1" } }))
        .status,
      400,
    );
    assert.equal(
      (await lea("/auth/register", { body: { email: "lea@exemple.fr", password: "court" } }))
        .status,
      400,
    );
    const ok = await lea("/auth/register", {
      body: { email: "Lea@Exemple.fr", password: "motdepasse1", first_name: "Léa" },
    });
    assert.equal(ok.status, 201);
    assert.equal(ok.data.user.email, "lea@exemple.fr");
    assert.match(ok.setCookie, /HttpOnly/);
    assert.match(ok.setCookie, /SameSite=Lax/);

    assert.equal((await lea("/auth/session")).data.user.email, "lea@exemple.fr");
    const profil = (await lea("/profile")).data;
    assert.equal(profil.first_name, "Léa");
    assert.equal(profil.weekly_capacity_hours, 35);

    const doublon = await client(serveur.base)("/auth/register", {
      body: { email: "lea@exemple.fr", password: "motdepasse1" },
    });
    assert.equal(doublon.status, 409);

    assert.equal(
      (
        await marc("/auth/register", {
          body: { email: "marc@exemple.fr", password: "motdepasse2" },
        })
      ).status,
      201,
    );
  });

  test("profil : mise à jour et bornes de capacité", async () => {
    const maj = await lea("/profile", {
      method: "PATCH",
      body: { business_name: "Studio Léa", weekly_capacity_hours: 28, email: "pirate@x.fr" },
    });
    assert.equal(maj.data.business_name, "Studio Léa");
    assert.equal(maj.data.weekly_capacity_hours, 28);
    assert.equal(maj.data.email, "lea@exemple.fr", "l'e-mail n'est pas modifiable par le profil");
    assert.equal(
      (await lea("/profile", { method: "PATCH", body: { weekly_capacity_hours: 500 } })).status,
      400,
    );
  });

  let contactId;
  let projetId;

  test("contacts : création, lecture, modification", async () => {
    const cree = await lea("/data/contacts", {
      body: {
        first_name: "Hélène",
        last_name: "Dupré",
        company: "",
        category: "client",
        tags: ["vip", "web"],
        user_id: "autre-utilisateur",
        id: "identifiant-choisi",
      },
    });
    assert.equal(cree.status, 201);
    contactId = cree.data.id;
    assert.notEqual(contactId, "identifiant-choisi");
    assert.notEqual(cree.data.user_id, "autre-utilisateur");
    assert.deepEqual(cree.data.tags, ["vip", "web"]);
    assert.equal(cree.data.company, null, "un champ vide est stocké comme absent");

    const maj = await lea(`/data/contacts/${contactId}`, {
      method: "PATCH",
      body: { company: "Atelier Dupré", tags: [] },
    });
    assert.equal(maj.data.company, "Atelier Dupré");
    assert.deepEqual(maj.data.tags, []);
    assert.ok(maj.data.updated_at >= cree.data.updated_at);

    assert.equal((await lea(`/data/contacts/${contactId}`)).data.first_name, "Hélène");
    assert.equal((await lea("/data/contacts")).data.length, 1);
    assert.equal((await lea("/data/contacts/inexistant")).status, 404);
    assert.equal(
      (await lea("/data/contacts", { body: { first_name: "X", category: "inconnue" } })).status,
      400,
    );
  });

  test("projets, tâches, événements et opérations liés", async () => {
    const projet = await lea("/data/projects", {
      body: { name: "Site vitrine", contact_id: contactId, budget_ht: 2500.5, color: 2 },
    });
    assert.equal(projet.status, 201);
    projetId = projet.data.id;
    assert.equal(projet.data.budget_ht, 2500.5);
    assert.equal(projet.data.status, "en_cours");
    assert.equal((await lea("/data/projects", { body: { description: "sans nom" } })).status, 400);

    const tache = await lea("/data/tasks", {
      body: {
        title: "Envoyer le devis",
        due_date: "2026-12-24",
        estimated_minutes: 90,
        contact_id: contactId,
        project_id: projetId,
      },
    });
    assert.equal(tache.status, 201);
    assert.equal(tache.data.status, "a_faire");
    assert.equal(tache.data.priority, "moyenne");
    assert.equal(tache.data.project_id, projetId);

    const terminee = await lea(`/data/tasks/${tache.data.id}`, {
      method: "PATCH",
      body: { status: "terminee", completed_at: "2026-12-20T10:00:00.000Z", position: 1.5 },
    });
    assert.equal(terminee.data.status, "terminee");
    assert.equal(terminee.data.position, 1.5);
    const sansEcheance = await lea(`/data/tasks/${tache.data.id}`, {
      method: "PATCH",
      body: { due_date: null, estimated_minutes: null },
    });
    assert.equal(sansEcheance.data.due_date, null);
    assert.equal(sansEcheance.data.estimated_minutes, null);

    const evenement = await lea("/data/events", {
      body: {
        title: "Point projet",
        starts_at: "2026-12-21T09:00:00.000Z",
        ends_at: "2026-12-21T10:00:00.000Z",
        all_day: true,
        project_id: projetId,
      },
    });
    assert.equal(evenement.status, 201);
    assert.equal(evenement.data.all_day, true, "booléen, pas 0/1");
    assert.equal(evenement.data.status, "confirme");
    assert.equal((await lea("/data/events", { body: { title: "Sans dates" } })).status, 400);

    const operation = await lea("/data/transactions", {
      body: { label: "Acompte", amount: "1200.40", direction: "recu", occurred_on: "" },
    });
    assert.equal(operation.status, 201);
    assert.equal(operation.data.amount, 1200.4);
    assert.match(operation.data.occurred_on, /^\d{4}-\d{2}-\d{2}$/, "date du jour par défaut");
  });

  test("tri des listes", async () => {
    await lea("/data/tasks", { body: { title: "Sans échéance" } });
    await lea("/data/tasks", { body: { title: "Tôt", due_date: "2026-01-05" } });
    await lea("/data/tasks", { body: { title: "Tard", due_date: "2026-11-05" } });
    const titres = (await lea("/data/tasks")).data.map((t) => t.title);
    assert.ok(titres.indexOf("Tôt") < titres.indexOf("Tard"));
    assert.equal(titres.at(-1) === "Sans échéance" || titres.at(-2) === "Sans échéance", true);
  });

  test("cloisonnement entre comptes", async () => {
    assert.deepEqual((await marc("/data/contacts")).data, []);
    assert.equal((await marc(`/data/contacts/${contactId}`)).status, 404);
    assert.equal(
      (await marc(`/data/contacts/${contactId}`, { method: "PATCH", body: { notes: "vu" } }))
        .status,
      404,
    );
    assert.equal((await marc(`/data/contacts/${contactId}`, { method: "DELETE" })).status, 404);
    // Impossible de rattacher une fiche au contact ou au projet d'un autre compte.
    assert.equal(
      (await marc("/data/tasks", { body: { title: "x", contact_id: contactId } })).status,
      400,
    );
    assert.equal(
      (await marc("/data/tasks", { body: { title: "x", project_id: projetId } })).status,
      400,
    );
    assert.equal((await lea(`/data/contacts/${contactId}`)).data.notes, null);
  });

  test("protection CSRF", async () => {
    const autreSite = await lea("/data/tasks", {
      body: { title: "x" },
      headers: { origin: "https://site-malveillant.example" },
    });
    assert.equal(autreSite.status, 403);
    const formulaire = await lea("/data/tasks", {
      method: "POST",
      body: "title=x",
      headers: { "content-type": "application/x-www-form-urlencoded" },
    });
    assert.equal(formulaire.status, 415);
    // Les navigateurs envoient ce type sans vérification préalable.
    const deguise = await lea("/data/tasks", {
      body: { title: "x" },
      headers: { "content-type": "text/plain; application/json" },
    });
    assert.equal(deguise.status, 415);
    const sansOrigine = await lea("/data/tasks", {
      body: { title: "x" },
      headers: { "sec-fetch-site": "cross-site" },
    });
    assert.equal(sansOrigine.status, 403);
    const memeOrigine = await lea("/data/tasks", {
      body: { title: "Même origine" },
      headers: { origin: serveur.base },
    });
    assert.equal(memeOrigine.status, 201);
  });

  test("suppression d'un contact : les fiches liées restent, déliées", async () => {
    const c = (await lea("/data/contacts", { body: { first_name: "Temporaire" } })).data;
    const t = (await lea("/data/tasks", { body: { title: "Liée", contact_id: c.id } })).data;
    assert.equal((await lea(`/data/contacts/${c.id}`, { method: "DELETE" })).status, 200);
    assert.equal((await lea(`/data/tasks/${t.id}`)).data.contact_id, null);
  });

  test("export puis import dans un autre compte", async () => {
    const exportLea = (await lea("/account/export")).data;
    assert.equal(exportLea.contacts.length, 1);
    assert.equal(exportLea.projets.length, 1);
    assert.equal(exportLea.compte.email, "lea@exemple.fr");
    assert.equal(JSON.stringify(exportLea).includes("password"), false);

    const importe = await marc("/account/import", { body: exportLea });
    assert.equal(importe.status, 200);
    assert.equal(importe.data.imported.contacts, 1);
    assert.equal(importe.data.imported.projets, 1);

    const contacts = (await marc("/data/contacts")).data;
    const projets = (await marc("/data/projects")).data;
    assert.notEqual(contacts[0].id, contactId, "identifiants régénérés");
    assert.equal(projets[0].contact_id, contacts[0].id, "liens recâblés");
    const taches = (await marc("/data/tasks")).data;
    const devis = taches.find((t) => t.title === "Envoyer le devis");
    assert.equal(devis.project_id, projets[0].id);
    assert.equal(devis.contact_id, contacts[0].id);
    // Le compte d'origine n'a pas bougé.
    assert.equal((await lea("/data/contacts")).data.length, 1);
  });

  test("mot de passe : changement, sessions fermées, reconnexion", async () => {
    const autreAppareil = client(serveur.base);
    await autreAppareil("/auth/login", {
      body: { email: "lea@exemple.fr", password: "motdepasse1" },
    });
    assert.equal((await autreAppareil("/profile")).status, 200);
    // Un jeton d'agent IA créé avant le changement (par un intrus, par exemple).
    const jeton = (await lea("/tokens", { body: { name: "Avant changement" } })).data.token;
    const ping = () =>
      fetch(`${serveur.base}/api/mcp`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${jeton}` },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
      });
    assert.equal((await ping()).status, 200);

    assert.equal(
      (
        await lea("/auth/password", {
          body: { current_password: "faux", password: "nouveaumotdepasse" },
        })
      ).status,
      400,
    );
    assert.equal((await ping()).status, 200, "un essai raté ne révoque rien");
    const change = await lea("/auth/password", {
      body: { current_password: "motdepasse1", password: "nouveaumotdepasse" },
    });
    assert.equal(change.status, 200);
    assert.equal(change.data.jetons_revoques, 1);
    assert.equal((await lea("/profile")).status, 200, "la session courante est conservée");
    assert.equal((await autreAppareil("/profile")).status, 401, "les autres sont fermées");
    assert.equal((await ping()).status, 401, "les jetons d'agent sont révoqués");
    assert.deepEqual((await lea("/tokens")).data, []);

    const ancien = await client(serveur.base)("/auth/login", {
      body: { email: "lea@exemple.fr", password: "motdepasse1" },
    });
    assert.equal(ancien.status, 401);
    assert.equal(
      (await lea("/auth/password", { body: { token: "jeton-invente", password: "encoreunautre" } }))
        .status,
      400,
    );
  });

  test("déconnexion", async () => {
    assert.equal((await marc("/auth/logout", { body: {} })).status, 200);
    assert.equal((await marc("/auth/session")).data.user, null);
    assert.equal((await marc("/data/contacts")).status, 401);
  });

  test("suppression du compte : mot de passe exigé, puis tout disparaît", async () => {
    assert.equal((await lea("/account", { method: "DELETE" })).status, 400);
    assert.equal(
      (await lea("/account", { method: "DELETE", body: { password: "mauvais" } })).status,
      400,
    );
    assert.equal((await lea("/auth/session")).data.user.email, "lea@exemple.fr", "rien d'effacé");
    assert.equal(
      (await lea("/account", { method: "DELETE", body: { password: "nouveaumotdepasse" } })).status,
      200,
    );
    assert.equal((await lea("/auth/session")).data.user, null);
    const retour = await client(serveur.base)("/auth/login", {
      body: { email: "lea@exemple.fr", password: "nouveaumotdepasse" },
    });
    assert.equal(retour.status, 401);
  });

  test("limitation des tentatives de connexion", async () => {
    const brute = client(serveur.base);
    let dernier = 0;
    for (let i = 0; i < 12; i++) {
      dernier = (
        await brute("/auth/login", { body: { email: "marc@exemple.fr", password: `essai-${i}` } })
      ).status;
    }
    assert.equal(dernier, 429);
  });
});

describe("limitation des tentatives : chacun son compteur", () => {
  let serveur;
  // Derrière un proxy déclaré, l'adresse du visiteur vient de X-Forwarded-For :
  // c'est ce qui permet ici de simuler deux machines différentes.
  const depuis = (ip) => {
    const c = client(serveur.base);
    return (chemin, options = {}) =>
      c(chemin, { ...options, headers: { ...(options.headers ?? {}), "x-forwarded-for": ip } });
  };

  before(async () => {
    serveur = await demarrer({ TRUST_PROXY: "true" });
    await depuis("198.51.100.4")("/auth/register", {
      body: { email: "victime@exemple.fr", password: "motdepasse1" },
    });
  });
  after(() => serveur.arreter());

  test("un tiers ne peut pas verrouiller le compte d'un autre", async () => {
    const attaquant = depuis("203.0.113.9");
    const essai = (password) =>
      attaquant("/auth/login", { body: { email: "victime@exemple.fr", password } });
    for (let i = 0; i < 10; i++) assert.equal((await essai(`faux-${i}`)).status, 401);
    assert.equal((await essai("motdepasse1")).status, 429, "l'attaquant, lui, est bloqué");

    const victime = await depuis("198.51.100.4")("/auth/login", {
      body: { email: "victime@exemple.fr", password: "motdepasse1" },
    });
    assert.equal(victime.status, 200, "la victime se connecte toujours depuis chez elle");
  });

  test("des essais envoyés tous ensemble ne passent pas sous la limite", async () => {
    const attaquant = depuis("203.0.113.77");
    const reponses = await Promise.all(
      Array.from({ length: 40 }, (_, i) =>
        attaquant("/auth/login", {
          body: { email: "victime@exemple.fr", password: `rafale-${i}` },
        }),
      ),
    );
    const testes = reponses.filter((r) => r.status === 401).length;
    assert.equal(testes, 10, "dix mots de passe réellement essayés, pas un de plus");
    assert.equal(reponses.filter((r) => r.status === 429).length, 30);
  });

  test("une connexion réussie ne consomme pas le compteur", async () => {
    const chezElle = depuis("198.51.100.4");
    const connexion = (password) =>
      chezElle("/auth/login", { body: { email: "victime@exemple.fr", password } });
    // Neuf erreurs, une réussite, puis neuf erreurs : jamais dix d'affilée.
    for (let i = 0; i < 9; i++) assert.equal((await connexion("faux")).status, 401);
    assert.equal((await connexion("motdepasse1")).status, 200);
    for (let i = 0; i < 9; i++) assert.equal((await connexion("faux")).status, 401);
    assert.equal((await connexion("motdepasse1")).status, 200);
  });

  test("une adresse démesurée est refusée sans être mémorisée", async () => {
    const r = await depuis("192.0.2.1")("/auth/login", {
      body: { email: `${"a".repeat(400)}@exemple.fr`, password: "x" },
    });
    assert.equal(r.status, 401);
  });

  test("inscription : adresse et mot de passe bornés", async () => {
    const inscrire = (email, password) =>
      depuis("192.0.2.2")("/auth/register", { body: { email, password } });
    assert.equal((await inscrire(`${"a".repeat(400)}@exemple.fr`, "motdepasse1")).status, 400);
    assert.equal((await inscrire("long@exemple.fr", "x".repeat(1025))).status, 400);
    const connexion = await depuis("192.0.2.2")("/auth/login", {
      body: { email: "victime@exemple.fr", password: "x".repeat(1025) },
    });
    assert.equal(connexion.status, 401);
  });
});

describe("plafond de fiches par espace (MAX_FICHES)", () => {
  let serveur;
  before(async () => {
    serveur = await demarrer({ MAX_FICHES: "3" });
  });
  after(() => serveur.arreter());

  test("création et import s'arrêtent à la limite, type par type", async () => {
    const api = client(serveur.base);
    await api("/auth/register", { body: { email: "a@exemple.fr", password: "motdepasse1" } });
    const contact = () => api("/data/contacts", { body: { first_name: "Contact" } });
    for (let i = 0; i < 2; i++) assert.equal((await contact()).status, 201);

    const deux = [{ first_name: "Un" }, { first_name: "Deux" }];
    const refuse = await api("/account/import", { body: { contacts: deux } });
    assert.equal(refuse.status, 400);
    assert.match(refuse.data.error, /Limite atteinte/);
    assert.equal((await api("/data/contacts")).data.length, 2, "import annulé en entier");

    assert.equal((await contact()).status, 201);
    assert.equal((await contact()).status, 400);
    assert.equal((await api("/data/tasks", { body: { title: "Autre type" } })).status, 201);
  });
});

describe("inscriptions fermées (SIGNUP_ENABLED=false)", () => {
  let serveur;
  before(async () => {
    serveur = await demarrer({ SIGNUP_ENABLED: "false" });
  });
  after(() => serveur.arreter());

  test("le premier compte reste possible, pas les suivants", async () => {
    const premier = client(serveur.base);
    assert.equal((await premier("/auth/session")).data.signupEnabled, true);
    assert.equal(
      (
        await premier("/auth/register", {
          body: { email: "admin@exemple.fr", password: "motdepasse1" },
        })
      ).status,
      201,
    );
    const second = client(serveur.base);
    assert.equal((await second("/auth/session")).data.signupEnabled, false);
    assert.equal(
      (
        await second("/auth/register", {
          body: { email: "intrus@exemple.fr", password: "motdepasse1" },
        })
      ).status,
      403,
    );
  });
});

describe("serveur MCP (agents IA)", () => {
  let serveur;
  let lea;
  let jetonEcriture;
  let jetonLecture;
  let idJetonLecture;

  /** Envoie un message JSON-RPC au serveur MCP avec le jeton donné. */
  async function mcp(jeton, message, { method = "POST" } = {}) {
    const res = await fetch(`${serveur.base}/api/mcp`, {
      method,
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(jeton ? { authorization: `Bearer ${jeton}` } : {}),
      },
      body: method === "POST" ? JSON.stringify(message) : undefined,
    });
    const texte = await res.text();
    return { status: res.status, headers: res.headers, data: texte ? JSON.parse(texte) : null };
  }

  let prochainId = 1;
  /** Appelle un outil et renvoie sa sortie décodée. */
  async function outil(jeton, name, args = {}) {
    const { data } = await mcp(jeton, {
      jsonrpc: "2.0",
      id: prochainId++,
      method: "tools/call",
      params: { name, arguments: args },
    });
    assert.ok(data.result, JSON.stringify(data));
    const texte = data.result.content[0].text;
    return {
      erreur: data.result.isError === true,
      sortie: data.result.isError ? texte : JSON.parse(texte),
    };
  }

  before(async () => {
    serveur = await demarrer();
    lea = client(serveur.base);
    await lea("/auth/register", { body: { email: "lea@exemple.fr", password: "motdepasse1" } });
  });
  after(() => serveur.arreter());

  test("jetons : création, liste sans la valeur, portée", async () => {
    assert.equal((await client(serveur.base)("/tokens")).status, 401);

    const ecriture = await lea("/tokens", { body: { name: "Claude Code", scope: "write" } });
    assert.equal(ecriture.status, 201);
    jetonEcriture = ecriture.data.token;
    assert.match(jetonEcriture, /^ocrm_[\w-]{40,}$/);

    const lecture = await lea("/tokens", { body: { name: "Tableau de bord", scope: "read" } });
    jetonLecture = lecture.data.token;
    idJetonLecture = lecture.data.info.id;

    const liste = (await lea("/tokens")).data;
    assert.equal(liste.length, 2);
    assert.equal(JSON.stringify(liste).includes(jetonEcriture), false, "valeur jamais relistée");
    assert.equal(JSON.stringify(liste).includes("token_hash"), false);
    assert.equal(liste.find((j) => j.name === "Claude Code").hint, jetonEcriture.slice(-4));
  });

  test("accès refusé sans jeton valide", async () => {
    const init = { jsonrpc: "2.0", id: 1, method: "initialize", params: {} };
    const sans = await mcp(null, init);
    assert.equal(sans.status, 401);
    assert.match(sans.headers.get("www-authenticate"), /Bearer/);
    assert.equal((await mcp("ocrm_jeton-invente", init)).status, 401);
    // Un cookie de session ne suffit pas : le serveur MCP n'accepte que les jetons.
    assert.equal((await lea("/mcp", { body: init })).status, 401);
    assert.equal((await mcp(jetonEcriture, null, { method: "GET" })).status, 405);
  });

  test("poignée de main : initialize, notification, ping", async () => {
    const init = await mcp(jetonEcriture, {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "test", version: "1" },
      },
    });
    assert.equal(init.status, 200);
    assert.equal(init.data.id, 1);
    assert.equal(init.data.result.protocolVersion, "2025-06-18");
    assert.equal(init.data.result.serverInfo.name, "ocrm");
    assert.ok(init.data.result.capabilities.tools);
    assert.ok(init.data.result.instructions.length > 50);

    const inconnue = await mcp(jetonEcriture, {
      jsonrpc: "2.0",
      id: 2,
      method: "initialize",
      params: { protocolVersion: "1999-01-01" },
    });
    assert.match(inconnue.data.result.protocolVersion, /^\d{4}-\d{2}-\d{2}$/);
    assert.notEqual(inconnue.data.result.protocolVersion, "1999-01-01");

    const notification = await mcp(jetonEcriture, {
      jsonrpc: "2.0",
      method: "notifications/initialized",
    });
    assert.equal(notification.status, 202);
    assert.equal(notification.data, null);

    assert.deepEqual(
      (await mcp(jetonEcriture, { jsonrpc: "2.0", id: 3, method: "ping" })).data.result,
      {},
    );
    const absente = await mcp(jetonEcriture, { jsonrpc: "2.0", id: 4, method: "resources/list" });
    assert.equal(absente.data.error.code, -32601);
  });

  test("lot de messages : accepté, mais borné", async () => {
    const lot = (n) =>
      Array.from({ length: n }, (_, id) => ({ jsonrpc: "2.0", id, method: "ping" }));
    const petit = await mcp(jetonEcriture, lot(20));
    assert.equal(petit.status, 200);
    assert.equal(petit.data.length, 20);
    const grand = await mcp(jetonEcriture, lot(21));
    assert.equal(grand.status, 400);
    assert.match(grand.data.error.message, /20 messages/);
  });

  test("liste des outils selon la portée du jeton", async () => {
    const lister = async (jeton) =>
      (await mcp(jeton, { jsonrpc: "2.0", id: 1, method: "tools/list" })).data.result.tools;

    const complets = await lister(jetonEcriture);
    const noms = complets.map((o) => o.name);
    for (const attendu of [
      "get_overview",
      "list_contacts",
      "create_contact",
      "update_contact",
      "delete_contact",
      "list_tasks",
      "create_task",
      "create_event",
      "create_project",
      "create_transaction",
    ]) {
      assert.ok(noms.includes(attendu), attendu);
    }
    assert.equal(noms.length, 22);
    for (const o of complets) {
      assert.equal(o.inputSchema.type, "object", o.name);
      assert.ok(o.description.length > 10, o.name);
    }
    const creerTache = complets.find((o) => o.name === "create_task");
    assert.deepEqual(creerTache.inputSchema.required, ["title"]);
    assert.deepEqual(creerTache.inputSchema.properties.priority.enum, [
      "basse",
      "moyenne",
      "haute",
    ]);
    assert.equal(
      complets.find((o) => o.name === "delete_contact").annotations.destructiveHint,
      true,
    );

    const lecture = (await lister(jetonLecture)).map((o) => o.name);
    assert.equal(lecture.length, 7);
    assert.ok(lecture.every((n) => n === "get_overview" || n.startsWith("list_")));
  });

  test("un agent gère le CRM de bout en bout", async () => {
    const contact = (
      await outil(jetonEcriture, "create_contact", {
        first_name: "Hélène",
        last_name: "Dupré",
        company: "Atelier Dupré",
        category: "client",
        tags: ["vip"],
      })
    ).sortie;
    assert.ok(contact.id);

    const projet = (
      await outil(jetonEcriture, "create_project", {
        name: "Site vitrine",
        contact_id: contact.id,
        budget_ht: 2500,
      })
    ).sortie;
    const hier = jourLocal(-1);
    const tache = (
      await outil(jetonEcriture, "create_task", {
        title: "Envoyer le devis",
        due_date: hier,
        priority: "haute",
        contact_id: contact.id,
        project_id: projet.id,
      })
    ).sortie;
    await outil(jetonEcriture, "create_task", { title: "Autre tâche", priority: "basse" });
    await outil(jetonEcriture, "create_event", {
      title: "Point projet",
      starts_at: new Date(Date.now() + 3_600_000).toISOString(),
      ends_at: new Date(Date.now() + 7_200_000).toISOString(),
      contact_id: contact.id,
    });
    await outil(jetonEcriture, "create_transaction", {
      label: "Acompte",
      amount: 750,
      direction: "recu",
    });

    // Recherche et filtres.
    const parTexte = (await outil(jetonEcriture, "list_contacts", { search: "dupré" })).sortie;
    assert.equal(parTexte.count, 1);
    assert.deepEqual(parTexte.items[0].tags, ["vip"]);
    assert.equal(
      (await outil(jetonEcriture, "list_contacts", { search: "100%_inconnu" })).sortie.count,
      0,
    );
    const hautes = (await outil(jetonEcriture, "list_tasks", { priority: "haute" })).sortie;
    assert.deepEqual(
      hautes.items.map((t) => t.title),
      ["Envoyer le devis"],
    );
    const duProjet = (await outil(jetonEcriture, "list_tasks", { project_id: projet.id })).sortie;
    assert.equal(duProjet.count, 1);
    const sansProjet = (await outil(jetonEcriture, "list_tasks", { project_id: null })).sortie;
    assert.deepEqual(
      sansProjet.items.map((t) => t.title),
      ["Autre tâche"],
    );
    const parDate = (await outil(jetonEcriture, "list_tasks", { from: hier, to: hier })).sortie;
    assert.equal(parDate.count, 1);
    const limitee = (await outil(jetonEcriture, "list_tasks", { limit: 1 })).sortie;
    assert.equal(limitee.count, 1);
    assert.equal(limitee.truncated, true);
    const uneFiche = (await outil(jetonEcriture, "list_tasks", { id: tache.id })).sortie;
    assert.equal(uneFiche.items[0].title, "Envoyer le devis");

    // Vue d'ensemble.
    const apercu = (await outil(jetonEcriture, "get_overview")).sortie;
    assert.equal(apercu.account.email, "lea@exemple.fr");
    assert.deepEqual(apercu.counts, {
      contacts: 1,
      projects: 1,
      events: 1,
      tasks: 2,
      transactions: 1,
    });
    assert.deepEqual(
      apercu.overdue_tasks.map((t) => t.title),
      ["Envoyer le devis"],
    );
    assert.equal(apercu.events_next_7_days.length, 1);
    assert.equal(apercu.events_next_7_days[0].all_day, false);
    assert.equal(apercu.active_projects[0].name, "Site vitrine");
    assert.equal(apercu.cash_this_month.received, 750);
    assert.equal(apercu.cash_this_month.balance, 750);

    // Modification puis suppression ; l'interface voit les mêmes données.
    const terminee = (
      await outil(jetonEcriture, "update_task", {
        id: tache.id,
        status: "terminee",
        completed_at: new Date().toISOString(),
      })
    ).sortie;
    assert.equal(terminee.status, "terminee");
    assert.equal(terminee.title, "Envoyer le devis", "les autres champs ne bougent pas");
    assert.equal((await lea(`/data/tasks/${tache.id}`)).data.status, "terminee");

    assert.deepEqual((await outil(jetonEcriture, "delete_contact", { id: contact.id })).sortie, {
      deleted: true,
    });
    assert.equal((await lea("/data/contacts")).data.length, 0);
    assert.equal((await lea(`/data/projects/${projet.id}`)).data.contact_id, null);
  });

  test("erreurs d'outil lisibles par l'agent", async () => {
    const invalide = await outil(jetonEcriture, "create_task", { title: "x", priority: "urgente" });
    assert.equal(invalide.erreur, true);
    assert.match(invalide.sortie, /priority/);
    assert.equal((await outil(jetonEcriture, "create_task", {})).erreur, true);
    assert.equal(
      (await outil(jetonEcriture, "update_task", { id: "inexistant", title: "y" })).erreur,
      true,
    );
    assert.equal((await outil(jetonEcriture, "list_tasks", { from: "demain" })).erreur, true);

    const inconnu = await mcp(jetonEcriture, {
      jsonrpc: "2.0",
      id: 9,
      method: "tools/call",
      params: { name: "drop_database", arguments: {} },
    });
    assert.equal(inconnu.data.error.code, -32602);
  });

  test("un jeton en lecture seule ne peut rien modifier", async () => {
    assert.equal((await outil(jetonLecture, "get_overview")).erreur, false);
    assert.equal((await outil(jetonLecture, "list_tasks")).erreur, false);
    const refus = await outil(jetonLecture, "create_contact", { first_name: "Intrus" });
    assert.equal(refus.erreur, true);
    assert.match(refus.sortie, /lecture seule/);
    assert.equal((await lea("/data/contacts")).data.length, 0);
  });

  test("cloisonnement : un jeton ne voit que son compte", async () => {
    const marc = client(serveur.base);
    await marc("/auth/register", { body: { email: "marc@exemple.fr", password: "motdepasse2" } });
    const jetonMarc = (await marc("/tokens", { body: { name: "Marc" } })).data.token;

    const tacheLea = (await outil(jetonEcriture, "list_tasks")).sortie.items[0];
    assert.equal((await outil(jetonMarc, "list_tasks")).sortie.count, 0);
    assert.equal((await outil(jetonMarc, "list_tasks", { id: tacheLea.id })).erreur, true);
    assert.equal(
      (await outil(jetonMarc, "update_task", { id: tacheLea.id, title: "piraté" })).erreur,
      true,
    );
    assert.equal((await outil(jetonMarc, "delete_task", { id: tacheLea.id })).erreur, true);
    assert.equal((await lea(`/data/tasks/${tacheLea.id}`)).data.title, tacheLea.title);
    // Marc ne peut pas révoquer le jeton de Léa.
    assert.equal((await marc(`/tokens/${idJetonLecture}`, { method: "DELETE" })).status, 404);
  });

  test("révocation : le jeton cesse de fonctionner aussitôt", async () => {
    const liste = (await lea("/tokens")).data;
    assert.ok(
      liste.find((j) => j.id === idJetonLecture).last_used_at,
      "dernière utilisation notée",
    );
    assert.equal((await lea(`/tokens/${idJetonLecture}`, { method: "DELETE" })).status, 200);
    const apres = await mcp(jetonLecture, { jsonrpc: "2.0", id: 1, method: "ping" });
    assert.equal(apres.status, 401);
    assert.equal((await mcp(jetonEcriture, { jsonrpc: "2.0", id: 1, method: "ping" })).status, 200);
  });
});

describe("audit : non-régressions", () => {
  let serveur;
  let zoe;

  before(async () => {
    serveur = await demarrer();
    zoe = client(serveur.base);
    await zoe("/auth/register", {
      body: { email: "zoe@exemple.fr", password: "motdepasse1", first_name: "Zoé" },
    });
  });
  after(() => serveur.arreter());

  test("un faux X-Forwarded-For ne contourne pas la limite de connexion", async () => {
    const essai = (ip) =>
      client(serveur.base)("/auth/login", {
        body: { email: "zoe@exemple.fr", password: "faux" },
        headers: ip ? { "x-forwarded-for": ip } : {},
      });
    for (let i = 0; i < 10; i++) await essai();
    assert.equal((await essai()).status, 429);
    assert.equal((await essai("203.0.113.7")).status, 429, "changer d'adresse ne remet pas à zéro");
  });

  test("en-têtes de sécurité sur les pages et l'API", async () => {
    const page = await fetch(`${serveur.base}/connexion`);
    const csp = page.headers.get("content-security-policy") ?? "";
    assert.match(csp, /frame-ancestors 'none'/);
    assert.match(csp, /object-src 'none'/);
    assert.doesNotMatch(csp, /script-src[^;]*'unsafe-inline'/, "pas de script en ligne libre");
    // Chaque script en ligne du rendu porte le nonce annoncé par la politique.
    const nonce = /script-src[^;]*'nonce-([^']+)'/.exec(csp)?.[1];
    assert.ok(nonce, "la politique annonce un nonce");
    const html = await page.text();
    const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
    assert.ok(scripts.length > 0);
    for (const s of scripts) assert.ok(s.includes(nonce), `script sans nonce : ${s}`);
    assert.equal(page.headers.get("x-frame-options"), "DENY");
    assert.equal(page.headers.get("x-content-type-options"), "nosniff");
    assert.equal(page.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
    assert.equal(page.headers.get("strict-transport-security"), null, "pas de HSTS en HTTP");

    const autre = await fetch(`${serveur.base}/connexion`);
    assert.notEqual(
      /'nonce-([^']+)'/.exec(autre.headers.get("content-security-policy"))?.[1],
      nonce,
      "le nonce change à chaque requête",
    );

    const api = await fetch(`${serveur.base}/api/auth/session`, {
      headers: { "x-forwarded-proto": "https" },
    });
    assert.equal(api.headers.get("x-content-type-options"), "nosniff");
    assert.equal(api.headers.get("x-frame-options"), "DENY");
    assert.match(api.headers.get("content-security-policy") ?? "", /default-src 'none'/);
    assert.match(api.headers.get("strict-transport-security") ?? "", /max-age=\d+/);
  });

  test("les adresses inconnues répondent comme les connues", async () => {
    const inconnue = await client(serveur.base)("/auth/login", {
      body: { email: "personne@exemple.fr", password: "motdepasse1" },
    });
    assert.equal(inconnue.status, 401);
    assert.equal(inconnue.data.error, "Adresse e-mail ou mot de passe incorrect.");
  });

  test("corps de requête démesuré refusé, même sans session", async () => {
    const res = await fetch(`${serveur.base}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "x@x.fr", password: "y".repeat(2 * 1024 * 1024) }),
    });
    assert.equal(res.status, 413);
  });

  test("cookie de session malformé : traité comme absent", async () => {
    const res = await fetch(`${serveur.base}/api/auth/session`, {
      headers: { cookie: "crm_session=%E0%A4%A" },
    });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).user, null);
    assert.equal((await fetch(`${serveur.base}/api/%E0`)).status, 400);
  });

  test("propriétés héritées ignorées (constructor, toString…)", async () => {
    assert.equal((await zoe("/data/constructor")).status, 404);
    assert.equal((await zoe("/data/__proto__")).status, 404);
    const cree = await zoe("/data/contacts", { body: { first_name: "A", constructor: "x" } });
    assert.equal(cree.status, 201);
    assert.equal((await zoe("/profile", { method: "PATCH", body: { toString: "x" } })).status, 200);
  });

  test("bornes numériques : 400 lisible plutôt qu'erreur 500", async () => {
    const p = (await zoe("/data/projects", { body: { name: "P" } })).data;
    for (const corps of [{ color: 9 }, { budget_ht: -5 }, { budget_ht: 1e12 }]) {
      const r = await zoe(`/data/projects/${p.id}`, { method: "PATCH", body: corps });
      assert.equal(r.status, 400, JSON.stringify(corps));
      assert.match(r.data.error, /minimum|maximum/);
    }
    // Arrondi aux centimes, ce nombre devenait infini et se relisait vide.
    const infini = await zoe("/data/projects", { body: { name: "I", budget_ht: 1e307 } });
    assert.equal(infini.status, 400);
    assert.equal(
      (await zoe("/data/tasks", { body: { title: "t", estimated_minutes: 0 } })).status,
      400,
    );
    assert.equal(
      (await zoe("/data/transactions", { body: { label: "l", amount: -10 } })).status,
      400,
    );
    assert.equal(
      (await zoe("/profile", { method: "PATCH", body: { weekly_capacity_hours: 0 } })).status,
      400,
    );
  });

  test("dates validées et normalisées", async () => {
    assert.equal(
      (await zoe("/data/tasks", { body: { title: "t", due_date: "demain" } })).status,
      400,
    );
    assert.equal(
      (await zoe("/data/tasks", { body: { title: "t", due_date: "2026-02-30" } })).status,
      400,
    );
    const fin = await zoe("/data/events", {
      body: { title: "e", starts_at: "2026-12-24T10:00:00Z", ends_at: "2026-12-24T09:00:00Z" },
    });
    assert.equal(fin.status, 400);
    assert.match(fin.data.error, /fin/);

    const ev = await zoe("/data/events", {
      body: {
        title: "e",
        starts_at: "2026-12-24T09:30:00+01:00",
        ends_at: "2026-12-24T10:30:00+01:00",
      },
    });
    assert.equal(ev.status, 201);
    assert.equal(ev.data.starts_at, "2026-12-24T08:30:00.000Z", "fuseau converti en UTC");
    // La fin ne peut pas non plus passer avant le début par une modification.
    const recule = await zoe(`/data/events/${ev.data.id}`, {
      method: "PATCH",
      body: { ends_at: "2026-12-24T07:00:00Z" },
    });
    assert.equal(recule.status, 400);
  });

  test("une modification ne peut pas vider un champ obligatoire", async () => {
    const t = (await zoe("/data/tasks", { body: { title: "garde" } })).data;
    assert.equal(
      (await zoe(`/data/tasks/${t.id}`, { method: "PATCH", body: { title: "" } })).status,
      400,
    );
    const op = (await zoe("/data/transactions", { body: { label: "op", amount: 1 } })).data;
    assert.equal(
      (await zoe(`/data/transactions/${op.id}`, { method: "PATCH", body: { occurred_on: "" } }))
        .status,
      400,
    );
    assert.equal((await zoe(`/data/tasks/${t.id}`)).data.title, "garde");
  });

  test('booléens : "false" vaut faux', async () => {
    const ev = await zoe("/data/events", {
      body: {
        title: "e",
        starts_at: "2026-12-24T10:00:00Z",
        ends_at: "2026-12-24T11:00:00Z",
        all_day: "false",
      },
    });
    assert.equal(ev.data.all_day, false);
    const bad = await zoe("/data/events", {
      body: {
        title: "e",
        starts_at: "2026-12-24T10:00:00Z",
        ends_at: "2026-12-24T11:00:00Z",
        all_day: "peut-être",
      },
    });
    assert.equal(bad.status, 400);
  });

  test("texte trop long refusé plutôt que tronqué", async () => {
    const r = await zoe("/data/contacts", { body: { first_name: "N", notes: "x".repeat(10_001) } });
    assert.equal(r.status, 400);
    assert.match(r.data.error, /10000 caractères/);
    const tags = await zoe("/data/contacts", { body: { first_name: "N", tags: ["x".repeat(51)] } });
    assert.equal(tags.status, 400);
    const doublons = await zoe("/data/contacts", {
      body: { first_name: "N", tags: [" a ", "a", "b"] },
    });
    assert.deepEqual(doublons.data.tags, ["a", "b"]);
  });

  test("devise : code à trois lettres exigé, euro par défaut", async () => {
    // Un code mal formé fait planter le formatage des montants dans le navigateur.
    const op = (currency) =>
      zoe("/data/transactions", {
        body: { label: "Devise", amount: 10, occurred_on: "2026-01-01", currency },
      });
    for (const mauvaise of ["€€€", "12", "E1R", "EU"]) {
      const r = await op(mauvaise);
      assert.equal(r.status, 400, `devise « ${mauvaise} » acceptée`);
      assert.match(r.data.error, /devise/);
    }
    assert.equal((await op("usd")).data.currency, "USD");
    assert.equal((await op("")).data.currency, "EUR");
    assert.equal((await op(null)).data.currency, "EUR");
    const sans = await zoe("/data/transactions", {
      body: { label: "Sans devise", amount: 10, occurred_on: "2026-01-01" },
    });
    assert.equal(sans.data.currency, "EUR");
    // Une modification ne peut pas non plus vider ni corrompre la devise.
    const vide = await zoe(`/data/transactions/${sans.data.id}`, {
      method: "PATCH",
      body: { currency: "" },
    });
    assert.equal(vide.data.currency, "EUR");
    const faux = await zoe(`/data/transactions/${sans.data.id}`, {
      method: "PATCH",
      body: { currency: "€" },
    });
    assert.equal(faux.status, 400);
  });

  test("saisies incohérentes refusées", async () => {
    const refuse = async (table, body) => {
      const r = await zoe(`/data/${table}`, { body });
      assert.equal(r.status, 400, `${table} accepté : ${JSON.stringify(body)}`);
    };
    await refuse("tasks", { title: "   " });
    await refuse("contacts", {});
    await refuse("contacts", { first_name: " ", notes: "sans nom" });
    await refuse("projects", { name: "P", starts_on: "2026-06-10", due_on: "2026-06-01" });
    await refuse("events", {
      title: "E",
      starts_at: "2026-02-30T10:00:00Z",
      ends_at: "2026-02-30T11:00:00Z",
    });
    for (const amount of [[5], " x", "0x10"]) {
      await refuse("transactions", { label: "T", amount, occurred_on: "2026-01-01" });
    }
    const op = await zoe("/data/transactions", {
      body: { label: "T", amount: 0.1 + 0.2, occurred_on: "2026-01-01" },
    });
    assert.equal(op.data.amount, 0.3, "arrondi au centime");
    const nul = await zoe("/data/tasks", { body: { title: "avant\u0000après" } });
    assert.equal(nul.data.title, "avantaprès");

    // Une fiche reste modifiable champ par champ, sauf pour devenir incohérente.
    const p = (await zoe("/data/projects", { body: { name: "P", starts_on: "2026-06-10" } })).data;
    const maj = (body) => zoe(`/data/projects/${p.id}`, { method: "PATCH", body });
    assert.equal((await maj({ due_on: "2026-06-01" })).status, 400);
    assert.equal((await maj({ due_on: "2026-06-30" })).status, 200);
  });

  test("la date de fin suit le statut d'une tâche et d'un projet", async () => {
    const t = (await zoe("/data/tasks", { body: { title: "À finir" } })).data;
    const maj = async (body) =>
      (await zoe(`/data/tasks/${t.id}`, { method: "PATCH", body })).data.completed_at;
    const fin = await maj({ status: "terminee" });
    assert.ok(fin, "terminée : datée sans que le client s'en charge");
    assert.equal(await maj({ status: "terminee" }), fin, "la date d'origine est gardée");
    assert.equal(await maj({ title: "Renommée" }), fin);
    assert.equal(await maj({ status: "a_faire" }), null, "rouverte : plus de date");
    const choisie = "2026-01-02T10:00:00.000Z";
    assert.equal(await maj({ status: "terminee", completed_at: choisie }), choisie);
    const p = await zoe("/data/projects", { body: { name: "Fini", status: "termine" } });
    assert.equal(p.data.completed_on, jourLocal());
  });

  test("import : dates de création illisibles remplacées, fiches anciennes acceptées", async () => {
    const r = await zoe("/account/import", {
      body: {
        contacts: [{ notes: "ancienne fiche sans nom", created_at: "n'importe quoi" }],
        taches: [{ title: "Vieille", status: "terminee", created_at: "2020-05-04T08:00:00Z" }],
      },
    });
    assert.equal(r.status, 200);
    const c = (await zoe("/data/contacts")).data.find((x) => x.notes === "ancienne fiche sans nom");
    assert.ok(!Number.isNaN(Date.parse(c.created_at)));
    const v = (await zoe("/data/tasks")).data.find((x) => x.title === "Vieille");
    assert.equal(v.created_at, "2020-05-04T08:00:00.000Z");
    assert.equal(v.completed_at, null, "on n'invente pas une date de fin à la reprise");
  });

  test("import : profil complété sans être écrasé, erreur située", async () => {
    await zoe("/profile", { method: "PATCH", body: { business_name: "" } });
    const ok = await zoe("/account/import", {
      body: {
        profil: { first_name: "Autre", business_name: "Studio importé", weekly_capacity_hours: 10 },
        contacts: [{ id: "c1", first_name: "Importé" }],
      },
    });
    assert.equal(ok.status, 200);
    const profil = (await zoe("/profile")).data;
    assert.equal(profil.first_name, "Zoé", "champ déjà rempli : conservé");
    assert.equal(profil.business_name, "Studio importé", "champ vide : complété");
    assert.equal(profil.weekly_capacity_hours, 35, "capacité conservée");

    const avant = (await zoe("/data/contacts")).data.length;
    const ko = await zoe("/account/import", {
      body: { contacts: [{ first_name: "Bon" }, { first_name: "Mauvais", category: "inconnue" }] },
    });
    assert.equal(ko.status, 400);
    assert.match(ko.data.error, /contacts, fiche n° 2/);
    assert.equal((await zoe("/data/contacts")).data.length, avant, "rien d'importé");
  });

  test("agent IA : les jours suivent le fuseau du serveur", async () => {
    const jeton = (await zoe("/tokens", { body: { name: "t" } })).data.token;
    const appel = async (name, args = {}) => {
      const res = await fetch(`${serveur.base}/api/mcp`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${jeton}` },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name, arguments: args },
        }),
      });
      const { result } = await res.json();
      return result.isError ? result.content[0].text : JSON.parse(result.content[0].text);
    };
    // Un rendez-vous à 0 h 30 heure locale appartient bien à ce jour-là.
    const demain = jourLocal(1);
    const [a, m, j] = demain.split("-").map(Number);
    const debut = new Date(a, m - 1, j, 0, 30);
    const fin = new Date(a, m - 1, j, 1, 30);
    const cree = await appel("create_event", {
      title: "Tôt le matin",
      starts_at: debut.toISOString(),
      ends_at: fin.toISOString(),
    });
    assert.ok(cree.id, JSON.stringify(cree));
    const ceJour = await appel("list_events", { from: demain, to: demain });
    assert.ok(ceJour.items.some((e) => e.title === "Tôt le matin"));
    const veille = await appel("list_events", { from: jourLocal(0), to: jourLocal(0) });
    assert.ok(!veille.items.some((e) => e.title === "Tôt le matin"));
    const apercu = await appel("get_overview");
    assert.equal(apercu.today, jourLocal(0));
    assert.ok(apercu.timezone);
    assert.match(await appel("create_transaction", { label: "x", amount: -5 }), /minimum/);
  });
});

describe("équipe : plusieurs membres sur un même serveur", () => {
  let serveur;
  /** Lance l'outil d'administration sur la base du serveur de test. */
  const admin = (...args) => {
    try {
      return execFileSync(
        process.execPath,
        [
          "--disable-warning=ExperimentalWarning",
          path.join(racine, "scripts", "admin.mjs"),
          ...args,
        ],
        {
          env: { ...process.env, DATABASE_PATH: serveur.base_sqlite, APP_URL: serveur.base },
          encoding: "utf8",
        },
      );
    } catch (e) {
      return `ERREUR ${e.stderr}`;
    }
  };
  const membres = {};

  before(async () => {
    serveur = await demarrer({ SIGNUP_ENABLED: "false" });
  });
  after(() => serveur.arreter());

  test("l'administratrice ouvre le serveur, puis les inscriptions sont fermées", async () => {
    membres.ana = client(serveur.base);
    const premier = await membres.ana("/auth/register", {
      body: { email: "ana@agence.fr", password: "motdepasse-ana" },
    });
    assert.equal(premier.status, 201, "premier compte toujours possible");
    const intrus = await client(serveur.base)("/auth/register", {
      body: { email: "intrus@exemple.fr", password: "motdepasse1" },
    });
    assert.equal(intrus.status, 403);
  });

  test("les collègues sont ajoutés par la ligne de commande", async () => {
    assert.match(admin("create-user", "ben@agence.fr", "motdepasse-ben"), /Compte créé/);
    assert.match(
      admin("create-user", "Chloe@Agence.fr", "motdepasse-chloe"),
      /Compte créé : chloe@agence.fr/,
    );
    assert.match(admin("create-user", "ben@agence.fr", "autre-mdp-1"), /existe déjà/);
    const liste = admin("users");
    for (const e of ["ana@agence.fr", "ben@agence.fr", "chloe@agence.fr"]) {
      assert.match(liste, new RegExp(e));
    }
    for (const [nom, email, mdp] of [
      ["ben", "ben@agence.fr", "motdepasse-ben"],
      ["chloe", "CHLOE@agence.fr", "motdepasse-chloe"],
    ]) {
      membres[nom] = client(serveur.base);
      const r = await membres[nom]("/auth/login", { body: { email, password: mdp } });
      assert.equal(r.status, 200, nom);
    }
  });

  test("trois membres travaillent en même temps sans erreur ni perte", async () => {
    const parMembre = 40;
    const ecritures = Object.entries(membres).flatMap(([nom, appel]) =>
      Array.from({ length: parMembre }, (_, i) =>
        appel(i % 2 ? "/data/tasks" : "/data/contacts", {
          body: i % 2 ? { title: `${nom} tâche ${i}` } : { first_name: `${nom} contact ${i}` },
        }),
      ),
    );
    const resultats = await Promise.all(ecritures);
    const echecs = resultats.filter((r) => r.status !== 201);
    assert.equal(echecs.length, 0, JSON.stringify(echecs.slice(0, 3).map((r) => r.data)));
    for (const [nom, appel] of Object.entries(membres)) {
      const contacts = (await appel("/data/contacts")).data;
      const taches = (await appel("/data/tasks")).data;
      assert.equal(contacts.length, parMembre / 2, nom);
      assert.equal(taches.length, parMembre / 2, nom);
      assert.ok(
        contacts.every((c) => c.first_name.startsWith(nom)),
        `${nom} ne voit que ses fiches`,
      );
    }
  });

  test("aucune donnée n'est partagée entre membres", async () => {
    const contactAna = (await membres.ana("/data/contacts")).data[0];
    assert.equal((await membres.ben(`/data/contacts/${contactAna.id}`)).status, 404);
    const tache = await membres.ben("/data/tasks", {
      body: { title: "x", contact_id: contactAna.id },
    });
    assert.equal(tache.status, 400, "impossible de lier une fiche d'un collègue");
  });

  test("seule passerelle : copier ses fiches chez un collègue par export / import", async () => {
    const exportAna = (await membres.ana("/account/export")).data;
    const avant = (await membres.chloe("/data/contacts")).data.length;
    const imp = await membres.chloe("/account/import", { body: { contacts: exportAna.contacts } });
    assert.equal(imp.status, 200);
    const apres = (await membres.chloe("/data/contacts")).data;
    assert.equal(apres.length, avant + exportAna.contacts.length);
    // C'est une copie : la modifier chez Chloé ne change rien chez Ana.
    const nom = exportAna.contacts[0].first_name;
    const copie = apres.find((c) => c.first_name === nom);
    await membres.chloe(`/data/contacts/${copie.id}`, {
      method: "PATCH",
      body: { notes: "modifié par Chloé" },
    });
    const original = (await membres.ana(`/data/contacts/${exportAna.contacts[0].id}`)).data;
    assert.equal(original.notes, null);
  });

  test("chaque membre a ses propres jetons d'agent IA", async () => {
    const jetonBen = (await membres.ben("/tokens", { body: { name: "Agent de Ben" } })).data.token;
    assert.equal(
      (await membres.ana("/tokens")).data.length,
      0,
      "Ana ne voit pas les jetons de Ben",
    );
    const res = await fetch(`${serveur.base}/api/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${jetonBen}` },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "get_overview", arguments: {} },
      }),
    });
    const apercu = JSON.parse((await res.json()).result.content[0].text);
    assert.equal(apercu.account.email, "ben@agence.fr");
    assert.equal(apercu.counts.contacts, 20, "l'agent de Ben ne voit que les fiches de Ben");
  });

  test("mot de passe oublié d'un membre : réinitialisé par l'administratrice", async () => {
    const lien = admin("reset-link", "ben@agence.fr").trim().split("\n").pop();
    assert.ok(lien.startsWith(serveur.base), lien);
    const token = new URL(lien).searchParams.get("token");
    const reset = await client(serveur.base)("/auth/password", {
      body: { token, password: "nouveau-mdp-ben" },
    });
    assert.equal(reset.status, 200);
    assert.equal((await membres.ben("/data/contacts")).status, 401, "sessions de Ben fermées");
    assert.equal((await membres.ana("/data/contacts")).status, 200, "les autres restent connectés");
    membres.ben = client(serveur.base);
    const login = await membres.ben("/auth/login", {
      body: { email: "ben@agence.fr", password: "nouveau-mdp-ben" },
    });
    assert.equal(login.status, 200);
  });

  test("départ d'un membre : son compte part, les autres restent intacts", async () => {
    assert.match(admin("delete-user", "chloe@agence.fr"), /supprimé/);
    assert.equal((await membres.chloe("/data/contacts")).status, 401);
    assert.equal((await membres.ana("/data/contacts")).data.length, 20);
    assert.equal((await membres.ben("/data/contacts")).data.length, 20);
    assert.doesNotMatch(admin("users"), /chloe/);
  });

  test("un même membre connecté sur deux appareils", async () => {
    const telephone = client(serveur.base);
    await telephone("/auth/login", {
      body: { email: "ana@agence.fr", password: "motdepasse-ana" },
    });
    await telephone("/data/contacts", { body: { first_name: "Saisi sur téléphone" } });
    const surOrdinateur = (await membres.ana("/data/contacts")).data;
    assert.ok(surOrdinateur.some((c) => c.first_name === "Saisi sur téléphone"));
    await telephone("/auth/logout", { body: {} });
    assert.equal(
      (await membres.ana("/data/contacts")).status,
      200,
      "se déconnecter du téléphone garde l'ordinateur connecté",
    );
  });
});

describe("migration : une base d'avant les espaces d'équipe", () => {
  let serveur;
  before(async () => {
    serveur = await demarrer({}, path.join(racine, "tests", "fixtures", "base-v2.sqlite"));
  });
  after(() => serveur.arreter());

  test("chaque compte retrouve ses données, son profil et ses jetons", async () => {
    for (const nom of ["Ana", "Ben"]) {
      const api = client(serveur.base);
      const login = await api("/auth/login", {
        body: {
          email: `${nom.toLowerCase()}@reference.fr`,
          password: `motdepasse-${nom.toLowerCase()}`,
        },
      });
      assert.equal(login.status, 200, nom);

      const espaces = (await api("/espaces")).data;
      assert.equal(espaces.length, 1);
      assert.equal(espaces[0].kind, "personnel");
      assert.equal(espaces[0].role, "proprietaire");

      const profil = (await api("/profile")).data;
      assert.equal(profil.business_name, `Studio ${nom}`);
      assert.equal(profil.weekly_capacity_hours, 30);

      const contacts = (await api("/data/contacts")).data;
      assert.deepEqual(
        contacts.map((c) => c.first_name),
        [`Client de ${nom}`],
      );
      assert.deepEqual(contacts[0].tags, ["vip"]);
      const projets = (await api("/data/projects")).data;
      assert.equal(projets.length, 1);
      assert.equal(projets[0].budget_ht, 1000);
      assert.equal(projets[0].contact_id, contacts[0].id, "liens conservés");
      const taches = (await api("/data/tasks")).data;
      assert.equal(taches[0].project_id, projets[0].id);
      assert.equal(taches[0].estimated_minutes, 90);
      assert.equal(taches[0].created_by, login.data.user.id, "auteur repris");
      assert.equal(taches[0].assigned_to, null);
      const rdv = (await api("/data/events")).data;
      assert.equal(rdv[0].contact_id, contacts[0].id);
      const operations = (await api("/data/transactions")).data;
      assert.equal(operations[0].amount, 400);

      const jetons = (await api("/tokens")).data;
      assert.equal(jetons.length, 1);
      assert.equal(jetons[0].name, `Agent de ${nom}`);
      assert.equal(jetons[0].workspace_id, espaces[0].id);
    }
  });

  test("un compte créé après la migration a aussi son espace personnel", async () => {
    const api = client(serveur.base);
    await api("/auth/register", {
      body: { email: "nouveau@reference.fr", password: "motdepasse1" },
    });
    const espaces = (await api("/espaces")).data;
    assert.equal(espaces.length, 1);
    assert.equal(espaces[0].kind, "personnel");
    assert.equal((await api("/data/contacts", { body: { first_name: "x" } })).status, 201);
  });
});

describe("espaces d'équipe", () => {
  let serveur;
  const ana = {};
  const ben = {};
  const chloe = {};
  let equipe;

  /** Appel dans un espace donné (en-tête X-OCRM-Espace). */
  const dans =
    (membre, espace) =>
    (chemin, opts = {}) =>
      membre.api(chemin, {
        ...opts,
        headers: { ...(opts.headers ?? {}), "x-ocrm-espace": espace },
      });

  before(async () => {
    serveur = await demarrer({ SIGNUP_ENABLED: "false" });
    ana.api = client(serveur.base);
    const r = await ana.api("/auth/register", {
      body: { email: "ana@agence.fr", password: "motdepasse-ana", first_name: "Ana" },
    });
    ana.id = r.data.user.id;
  });
  after(() => serveur.arreter());

  test("créer un espace d'équipe", async () => {
    const r = await ana.api("/espaces", { body: { name: "Agence Nord" } });
    assert.equal(r.status, 201);
    equipe = r.data.id;
    assert.equal(r.data.role, "proprietaire");
    assert.equal((await ana.api("/espaces", { body: { name: " " } })).status, 400);
    const liste = (await ana.api("/espaces")).data;
    assert.deepEqual(
      liste.map((e) => [e.kind, e.name]),
      [
        ["personnel", "Espace personnel"],
        ["equipe", "Agence Nord"],
      ],
    );
  });

  test("les données de l'espace personnel et de l'équipe sont séparées", async () => {
    await ana.api("/data/contacts", { body: { first_name: "Contact perso d'Ana" } });
    await dans(ana, equipe)("/data/contacts", { body: { first_name: "Client de l'agence" } });
    assert.deepEqual(
      (await ana.api("/data/contacts")).data.map((c) => c.first_name),
      ["Contact perso d'Ana"],
    );
    assert.deepEqual(
      (await dans(ana, equipe)("/data/contacts")).data.map((c) => c.first_name),
      ["Client de l'agence"],
    );
  });

  test("invitation : lien à usage unique, inscription même serveur fermé", async () => {
    const inv = await dans(ana, equipe)(`/espaces/${equipe}/invitations`, {
      body: { role: "membre" },
    });
    assert.equal(inv.status, 201);
    const apercu = await client(serveur.base)(`/invitations/${inv.data.token}`);
    assert.equal(apercu.status, 200);
    assert.equal(apercu.data.espace, "Agence Nord");
    assert.equal(apercu.data.invite_par, "Ana");

    // Sans invitation, le serveur fermé refuse ; avec, Ben peut s'inscrire.
    ben.api = client(serveur.base);
    assert.equal(
      (
        await ben.api("/auth/register", {
          body: { email: "ben@agence.fr", password: "motdepasse-ben" },
        })
      ).status,
      403,
    );
    const inscrit = await ben.api("/auth/register", {
      body: {
        email: "ben@agence.fr",
        password: "motdepasse-ben",
        first_name: "Ben",
        invitation: inv.data.token,
      },
    });
    assert.equal(inscrit.status, 201);
    ben.id = inscrit.data.user.id;
    assert.equal(inscrit.data.espace.workspace_id, equipe);
    const espacesBen = (await ben.api("/espaces")).data;
    assert.deepEqual(
      espacesBen.map((e) => [e.kind, e.role]),
      [
        ["personnel", "proprietaire"],
        ["equipe", "membre"],
      ],
    );

    // Le lien ne sert qu'une fois.
    assert.equal((await client(serveur.base)(`/invitations/${inv.data.token}`)).status, 404);
    const intrus = await client(serveur.base)("/auth/register", {
      body: { email: "intrus@x.fr", password: "motdepasse1", invitation: inv.data.token },
    });
    assert.equal(intrus.status, 403);
  });

  test("invitation acceptée par un compte existant ; révocation", async () => {
    chloe.api = client(serveur.base);
    // Chloé a déjà un compte (créé par l'administrateur).
    const admin = execFileSync(
      process.execPath,
      [
        "--disable-warning=ExperimentalWarning",
        path.join(racine, "scripts", "admin.mjs"),
        "create-user",
        "chloe@agence.fr",
        "motdepasse-chloe",
      ],
      { env: { ...process.env, DATABASE_PATH: serveur.base_sqlite }, encoding: "utf8" },
    );
    assert.match(admin, /Compte créé/);
    const login = await chloe.api("/auth/login", {
      body: { email: "chloe@agence.fr", password: "motdepasse-chloe" },
    });
    chloe.id = login.data.user.id;

    const revoquee = (
      await ana.api(`/espaces/${equipe}/invitations`, { body: { role: "lecteur" } })
    ).data;
    assert.equal((await ana.api(`/espaces/${equipe}/invitations`)).data.length, 1);
    assert.equal(
      (await ana.api(`/espaces/${equipe}/invitations/${revoquee.id}`, { method: "DELETE" })).status,
      200,
    );
    assert.equal((await chloe.api(`/invitations/${revoquee.token}`, { body: {} })).status, 404);

    const inv = (await ana.api(`/espaces/${equipe}/invitations`, { body: { role: "lecteur" } }))
      .data;
    const ok = await chloe.api(`/invitations/${inv.token}`, { body: {} });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.workspace_id, equipe);
    const membres = (await ana.api(`/espaces/${equipe}/membres`)).data;
    assert.deepEqual(
      membres.map((m) => [m.email, m.role]),
      [
        ["ana@agence.fr", "proprietaire"],
        ["ben@agence.fr", "membre"],
        ["chloe@agence.fr", "lecteur"],
      ],
    );

    // Déjà membre : une autre invitation ne change pas son rôle et n'est pas
    // consommée — elle reste valable pour la personne à qui elle était destinée.
    const pourUnAutre = (
      await ana.api(`/espaces/${equipe}/invitations`, { body: { role: "proprietaire" } })
    ).data;
    const deja = await chloe.api(`/invitations/${pourUnAutre.token}`, { body: {} });
    assert.equal(deja.status, 200);
    assert.equal(deja.data.deja_membre, true);
    const role = (await ana.api(`/espaces/${equipe}/membres`)).data.find(
      (m) => m.email === "chloe@agence.fr",
    ).role;
    assert.equal(role, "lecteur", "pas de promotion par une invitation destinée à un autre");
    assert.equal(
      (await client(serveur.base)(`/invitations/${pourUnAutre.token}`)).status,
      200,
      "l'invitation est toujours valable",
    );
    await ana.api(`/espaces/${equipe}/invitations/${pourUnAutre.id}`, { method: "DELETE" });
  });

  test("un espace étranger est introuvable, même en forgeant l'en-tête", async () => {
    const espacePersoAna = (await ana.api("/espaces")).data.find((e) => e.kind === "personnel").id;
    assert.equal((await dans(ben, espacePersoAna)("/data/contacts")).status, 404);
    assert.equal((await dans(ben, "inexistant")("/data/contacts")).status, 404);
    assert.equal((await ben.api(`/espaces/${espacePersoAna}/membres`)).status, 404);
    assert.equal((await dans(ben, equipe)("/data/contacts")).data.length, 1, "l'équipe, oui");
  });

  test("droits du membre : modifie les données, pas l'équipe ni les finances", async () => {
    const api = dans(ben, equipe);
    const c = await api("/data/contacts", { body: { first_name: "Ajouté par Ben" } });
    assert.equal(c.status, 201);
    assert.equal(c.data.created_by, ben.id);
    const maj = await dans(ana, equipe)(`/data/contacts/${c.data.id}`, {
      method: "PATCH",
      body: { notes: "relu par Ana" },
    });
    assert.equal(maj.data.created_by, ben.id);
    assert.equal(maj.data.updated_by, ana.id, "dernier auteur suivi");

    assert.equal(
      (await api(`/espaces/${equipe}/invitations`, { body: { role: "membre" } })).status,
      403,
    );
    assert.equal(
      (
        await api(`/espaces/${equipe}/membres/${chloe.id}`, {
          method: "PATCH",
          body: { role: "membre" },
        })
      ).status,
      403,
    );
    assert.equal(
      (await api(`/espaces/${equipe}`, { method: "PATCH", body: { name: "Piraté" } })).status,
      403,
    );

    // Finances : invisibles et intouchables.
    await dans(ana, equipe)("/data/transactions", { body: { label: "Acompte", amount: 900 } });
    assert.equal((await api("/data/transactions")).status, 403);
    assert.equal(
      (await api("/data/transactions", { body: { label: "x", amount: 1 } })).status,
      403,
    );
    const p = await dans(ana, equipe)("/data/projects", {
      body: { name: "Site", budget_ht: 5000 },
    });
    const vuParBen = (await api(`/data/projects/${p.data.id}`)).data;
    assert.equal(vuParBen.budget_ht, null, "budget masqué");
    await api(`/data/projects/${p.data.id}`, {
      method: "PATCH",
      body: { name: "Site web", budget_ht: 1 },
    });
    const vuParAna = (await dans(ana, equipe)(`/data/projects/${p.data.id}`)).data;
    assert.equal(vuParAna.name, "Site web");
    assert.equal(vuParAna.budget_ht, 5000, "budget intact");
    const exp = (await api("/account/export")).data;
    assert.equal(exp.operations, undefined, "pas de finances dans l'export d'un membre");
    assert.equal(exp.projets[0].budget_ht, null);
  });

  test("droits du lecteur : consulte seulement", async () => {
    const api = dans(chloe, equipe);
    assert.equal((await api("/data/contacts")).status, 200);
    assert.equal((await api("/data/contacts", { body: { first_name: "x" } })).status, 403);
    const c = (await api("/data/contacts")).data[0];
    assert.equal(
      (await api(`/data/contacts/${c.id}`, { method: "PATCH", body: { notes: "x" } })).status,
      403,
    );
    assert.equal((await api(`/data/contacts/${c.id}`, { method: "DELETE" })).status, 403);
    assert.equal(
      (await api("/account/import", { body: { contacts: [{ first_name: "x" }] } })).status,
      403,
    );
    assert.equal((await api("/data/transactions")).status, 403);
  });

  test("attribution : seulement à un membre de l'espace", async () => {
    const api = dans(ben, equipe);
    const t = await api("/data/tasks", { body: { title: "Maquettes", assigned_to: ben.id } });
    assert.equal(t.status, 201);
    assert.equal(t.data.assigned_to, ben.id);
    const e = await api("/data/events", {
      body: {
        title: "Point",
        starts_at: "2026-12-24T09:00:00Z",
        ends_at: "2026-12-24T10:00:00Z",
        assigned_to: chloe.id,
      },
    });
    assert.equal(e.status, 201);
    const etranger = (await client(serveur.base)("/auth/session")).data; // personne
    assert.equal(etranger.user, null);
    // Un compte hors de l'espace (Ana dans son espace perso n'a qu'elle) : refus.
    const perso = await ana.api("/data/tasks", { body: { title: "x", assigned_to: ben.id } });
    assert.equal(perso.status, 400);
    assert.match(perso.data.error, /pas membre/);
  });

  test("un propriétaire écarté ne revient pas par un lien qu'il a gardé", async () => {
    const { id: espace } = (await ana.api("/espaces", { body: { name: "Liens" } })).data;
    const lien = async (membre) =>
      (await membre.api(`/espaces/${espace}/invitations`, { body: { role: "proprietaire" } })).data
        .token;
    const rejoindre = (membre, token) => membre.api(`/invitations/${token}`, { body: {} });
    const roleDeBen = (role) =>
      ana.api(`/espaces/${espace}/membres/${ben.id}`, { method: "PATCH", body: { role } });

    // Rétrogradé, puis promu à nouveau : l'ancien lien reste mort.
    assert.equal((await rejoindre(ben, await lien(ana))).status, 200);
    const avantRetrogradation = await lien(ben);
    const dAna = await lien(ana);
    assert.equal((await roleDeBen("membre")).status, 200);
    assert.equal((await rejoindre(chloe, avantRetrogradation)).status, 404);
    assert.equal((await roleDeBen("proprietaire")).status, 200);
    assert.equal((await rejoindre(chloe, avantRetrogradation)).status, 404);

    // Retiré de l'espace : ses liens tombent, ceux d'Ana restent.
    const avantRetrait = await lien(ben);
    const retrait = await ana.api(`/espaces/${espace}/membres/${ben.id}`, { method: "DELETE" });
    assert.equal(retrait.status, 200);
    assert.equal((await rejoindre(ben, avantRetrait)).status, 404);
    assert.equal((await ana.api(`/espaces/${espace}/invitations`)).data.length, 1);
    assert.equal((await client(serveur.base)(`/invitations/${dAna}`)).status, 200);

    const fin = await ana.api(`/espaces/${espace}`, {
      method: "DELETE",
      body: { password: "motdepasse-ana" },
    });
    assert.equal(fin.status, 200);
  });

  test("rôles : promotion, dernier propriétaire protégé", async () => {
    const r = (role) => ({ method: "PATCH", body: { role } });
    assert.equal((await ana.api(`/espaces/${equipe}/membres/${ana.id}`, r("membre"))).status, 400);
    assert.equal(
      (await ana.api(`/espaces/${equipe}/membres/${ana.id}`, { method: "DELETE" })).status,
      400,
    );
    assert.equal((await ana.api(`/espaces/${equipe}/membres/${ben.id}`, r("chef"))).status, 400);
    assert.equal(
      (await ana.api(`/espaces/${equipe}/membres/${ben.id}`, r("proprietaire"))).status,
      200,
    );
    // Ben, désormais propriétaire, voit les finances.
    assert.equal((await dans(ben, equipe)("/data/transactions")).data.length, 1);
    assert.equal((await ben.api(`/espaces/${equipe}/membres/${ben.id}`, r("membre"))).status, 200);
    assert.equal((await dans(ben, equipe)("/data/transactions")).status, 403);
  });

  test("agent IA : jeton lié à l'espace, droits du rôle actuel", async () => {
    const jeton = (
      await ben.api("/tokens", { body: { name: "Agent de Ben", workspace_id: equipe } })
    ).data;
    assert.equal(jeton.info.workspace_id, equipe);
    assert.equal(
      (
        await chloe.api("/tokens", {
          body: { name: "x", workspace_id: (await ana.api("/espaces")).data[0].id },
        })
      ).status,
      400,
      "pas de jeton pour un espace dont on n'est pas membre",
    );
    const mcp = async (method, params) => {
      const res = await fetch(`${serveur.base}/api/mcp`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${jeton.token}` },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      return { status: res.status, data: await res.json() };
    };
    const outils = (await mcp("tools/list")).data.result.tools.map((o) => o.name);
    assert.ok(outils.includes("list_members"));
    assert.ok(outils.includes("create_task"));
    assert.ok(!outils.some((n) => n.includes("transaction")), "finances masquées pour un membre");

    const apercu = JSON.parse(
      (await mcp("tools/call", { name: "get_overview", arguments: {} })).data.result.content[0]
        .text,
    );
    assert.equal(apercu.workspace.name, "Agence Nord");
    assert.equal(apercu.workspace.your_role, "membre");
    assert.equal(apercu.cash_this_month, undefined);
    assert.equal(apercu.counts.transactions, undefined);
    assert.deepEqual(
      apercu.my_open_tasks.map((t) => t.title),
      ["Maquettes"],
    );

    const membres = JSON.parse(
      (await mcp("tools/call", { name: "list_members", arguments: {} })).data.result.content[0]
        .text,
    );
    assert.equal(membres.length, 3);
    const refus = (await mcp("tools/call", { name: "list_transactions", arguments: {} })).data
      .result;
    assert.equal(refus.isError, true);
    assert.match(refus.content[0].text, /propriétaires/);

    // Ben rétrogradé lecteur : son agent perd l'écriture aussitôt.
    await ana.api(`/espaces/${equipe}/membres/${ben.id}`, {
      method: "PATCH",
      body: { role: "lecteur" },
    });
    const lecture = (await mcp("tools/list")).data.result.tools.map((o) => o.name);
    assert.ok(!lecture.includes("create_task"));
    const ecrit = (await mcp("tools/call", { name: "create_task", arguments: { title: "x" } })).data
      .result;
    assert.equal(ecrit.isError, true);
    assert.match(ecrit.content[0].text, /lecteur/);
    await ana.api(`/espaces/${equipe}/membres/${ben.id}`, {
      method: "PATCH",
      body: { role: "membre" },
    });
  });

  test("départ d'un membre : tâches désattribuées, jetons révoqués", async () => {
    const jeton = (await chloe.api("/tokens", { body: { name: "x", workspace_id: equipe } })).data
      .token;
    assert.equal(
      (await chloe.api(`/espaces/${equipe}/membres/${chloe.id}`, { method: "DELETE" })).status,
      200,
    );
    assert.equal((await dans(chloe, equipe)("/data/contacts")).status, 404);
    const rdv = (await dans(ana, equipe)("/data/events")).data.find((e) => e.title === "Point");
    assert.equal(rdv.assigned_to, null, "rendez-vous de Chloé désattribué");
    const res = await fetch(`${serveur.base}/api/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${jeton}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    assert.equal(res.status, 401, "jeton révoqué");
    // Un propriétaire peut retirer un membre ; un membre ne peut pas retirer les autres.
    assert.equal(
      (await ben.api(`/espaces/${equipe}/membres/${ana.id}`, { method: "DELETE" })).status,
      403,
    );
  });

  test("suppression de compte : bloquée pour le seul propriétaire d'une équipe", async () => {
    const r = await ana.api("/account", { method: "DELETE", body: { password: "motdepasse-ana" } });
    assert.equal(r.status, 400);
    assert.match(r.data.error, /Agence Nord/);
    // Ben quitte son compte : ses fiches restent dans l'équipe, sans auteur.
    const c = (await dans(ben, equipe)("/data/contacts")).data.find(
      (x) => x.first_name === "Ajouté par Ben",
    );
    assert.equal(
      (await ben.api("/account", { method: "DELETE", body: { password: "motdepasse-ben" } }))
        .status,
      200,
    );
    const apres = (await dans(ana, equipe)(`/data/contacts/${c.id}`)).data;
    assert.equal(apres.first_name, "Ajouté par Ben");
    assert.equal(apres.created_by, null);
    const tache = (await dans(ana, equipe)("/data/tasks")).data.find(
      (t) => t.title === "Maquettes",
    );
    assert.equal(tache.assigned_to, null);
    // Ana, désormais seule, peut supprimer son compte : l'équipe vide part avec.
    assert.equal(
      (await ana.api("/account", { method: "DELETE", body: { password: "motdepasse-ana" } }))
        .status,
      200,
    );
  });

  test("supprimer un espace d'équipe : propriétaire et mot de passe", async () => {
    const api = client(serveur.base);
    const inv = execFileSync(
      process.execPath,
      [
        "--disable-warning=ExperimentalWarning",
        path.join(racine, "scripts", "admin.mjs"),
        "create-user",
        "dora@agence.fr",
        "motdepasse-dora",
      ],
      { env: { ...process.env, DATABASE_PATH: serveur.base_sqlite }, encoding: "utf8" },
    );
    assert.match(inv, /Compte créé/);
    await api("/auth/login", { body: { email: "dora@agence.fr", password: "motdepasse-dora" } });
    const e = (await api("/espaces", { body: { name: "Temporaire" } })).data;
    await dans({ api }, e.id)("/data/contacts", { body: { first_name: "x" } });
    // Dernier membre : « quitter » effacerait tout sans redemander le mot de passe.
    const moi = (await api("/auth/session")).data.user.id;
    const quitter = await api(`/espaces/${e.id}/membres/${moi}`, { method: "DELETE" });
    assert.equal(quitter.status, 400);
    assert.match(quitter.data.error, /dernier membre/);
    assert.equal((await dans({ api }, e.id)("/data/contacts")).data.length, 1, "rien n'est effacé");
    assert.equal(
      (await api(`/espaces/${e.id}`, { method: "DELETE", body: { password: "faux" } })).status,
      400,
    );
    assert.equal(
      (await api(`/espaces/${e.id}`, { method: "DELETE", body: { password: "motdepasse-dora" } }))
        .status,
      200,
    );
    assert.equal((await dans({ api }, e.id)("/data/contacts")).status, 404);
    const perso = (await api("/espaces")).data[0];
    assert.equal(perso.kind, "personnel");
    assert.equal(
      (
        await api(`/espaces/${perso.id}`, {
          method: "DELETE",
          body: { password: "motdepasse-dora" },
        })
      ).status,
      400,
      "l'espace personnel ne se supprime pas",
    );
  });
});

describe("mises à jour en direct", () => {
  let serveur;
  let equipe;
  const comptes = {};
  const fluxOuverts = [];

  /** Cookie de session d'un compte, que le client de test garde pour lui. */
  async function connecter(nom) {
    const body = { email: `${nom}@direct.fr`, password: `motdepasse-${nom}`, first_name: nom };
    const api = client(serveur.base);
    const r = await api("/auth/register", { body });
    return { api, id: r.data.user.id, cookie: r.setCookie.split(";")[0] };
  }

  /** Ouvre un flux et accumule ce qu'il reçoit. */
  async function suivre(compte, { espace = equipe, onglet = "" } = {}) {
    const coupure = new AbortController();
    const res = await fetch(`${serveur.base}/api/flux?espace=${espace}&onglet=${onglet}`, {
      headers: { cookie: compte.cookie },
      signal: coupure.signal,
    });
    const flux = { status: res.status, res, recus: [], fini: false, fermer: () => coupure.abort() };
    if (res.status !== 200) return flux;
    fluxOuverts.push(flux);
    const pret = new Promise((resolve) => {
      (async () => {
        const decodeur = new TextDecoder();
        let reste = "";
        try {
          for await (const morceau of res.body) {
            reste += decodeur.decode(morceau, { stream: true });
            resolve();
            const blocs = reste.split("\n\n");
            reste = blocs.pop();
            for (const bloc of blocs) {
              const type = /^event: (.+)$/m.exec(bloc)?.[1];
              if (type) flux.recus.push({ type, ...JSON.parse(/^data: (.+)$/m.exec(bloc)[1]) });
            }
          }
        } catch {
          /* coupé par le test */
        }
        flux.fini = true;
      })();
    });
    await pret;
    return flux;
  }

  const pause = (ms = 150) => new Promise((r) => setTimeout(r, ms));
  /** Attend ce que le flux reçoit à la suite d'une action. */
  async function apres(flux, action) {
    const avant = flux.recus.length;
    await action();
    await pause();
    return flux.recus.slice(avant);
  }
  const ici =
    (compte, onglet) =>
    (chemin, options = {}) =>
      compte.api(chemin, {
        ...options,
        headers: { "x-ocrm-espace": equipe, ...(onglet ? { "x-ocrm-onglet": onglet } : {}) },
      });

  before(async () => {
    serveur = await demarrer();
    for (const nom of ["ana", "ben", "tiers"]) comptes[nom] = await connecter(nom);
    equipe = (await comptes.ana.api("/espaces", { body: { name: "Direct" } })).data.id;
    const inv = await comptes.ana.api(`/espaces/${equipe}/invitations`, {
      body: { role: "membre" },
    });
    await comptes.ben.api(`/invitations/${inv.data.token}`, { body: {} });
  });
  after(async () => {
    for (const f of fluxOuverts) f.fermer();
    await serveur.arreter();
  });

  test("accès : connecté et membre de l'espace", async () => {
    assert.equal((await fetch(`${serveur.base}/api/flux?espace=${equipe}`)).status, 401);
    assert.equal((await suivre(comptes.tiers)).status, 404);
    const flux = await suivre(comptes.ben);
    assert.match(flux.res.headers.get("content-type"), /text\/event-stream/);
    assert.equal(flux.res.headers.get("x-accel-buffering"), "no");
    flux.fermer();
  });

  test("un collègue est averti aussitôt ; l'auteur ne l'est pas", async () => {
    const ben = await suivre(comptes.ben, { onglet: "ben-1" });
    const ana = await suivre(comptes.ana, { onglet: "ana-1" });
    const anaBis = await suivre(comptes.ana, { onglet: "ana-2" });
    const t0 = Date.now();
    const recus = await apres(ben, async () => {
      await ici(comptes.ana, "ana-1")("/data/tasks", { body: { title: "Secret du client" } });
      while (ben.recus.length === 0 && Date.now() - t0 < 2000) await pause(5);
    });
    assert.deepEqual(recus, [{ type: "change", sujets: ["tasks"] }], "le sujet, jamais le contenu");
    assert.deepEqual(ana.recus, [], "l'onglet auteur est déjà à jour");
    assert.equal(anaBis.recus.length, 1, "un autre appareil du même compte est averti");
    for (const f of [ben, ana, anaBis]) f.fermer();
  });

  test("les mouvements financiers ne sont signalés qu'aux propriétaires", async () => {
    const ben = await suivre(comptes.ben);
    const ana = await suivre(comptes.ana);
    const ecrire = () =>
      ici(comptes.ana)("/data/transactions", {
        body: { label: "Facture", amount: 10, occurred_on: "2026-01-01" },
      });
    assert.deepEqual(await apres(ben, ecrire), []);
    assert.deepEqual(await apres(ana, ecrire), [{ type: "change", sujets: ["transactions"] }]);
    ben.fermer();
    ana.fermer();
  });

  test("un import entier ne produit qu'une annonce", async () => {
    const ben = await suivre(comptes.ben);
    const recus = await apres(ben, () =>
      ici(comptes.ana)("/account/import", {
        body: {
          contacts: Array.from({ length: 300 }, (_, i) => ({ first_name: `C${i}` })),
          taches: [{ title: "Importée" }],
        },
      }),
    );
    assert.equal(recus.length, 1);
    assert.deepEqual(recus[0].sujets.sort(), ["contacts", "tasks"]);
    ben.fermer();
  });

  test("un agent IA qui modifie le CRM est vu en direct", async () => {
    const { token } = (
      await comptes.ana.api("/tokens", { body: { name: "Agent", workspace_id: equipe } })
    ).data;
    const ben = await suivre(comptes.ben);
    const recus = await apres(ben, () =>
      fetch(`${serveur.base}/api/mcp`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "create_task", arguments: { title: "Par l'agent" } },
        }),
      }),
    );
    assert.deepEqual(recus, [{ type: "change", sujets: ["tasks"] }]);
    ben.fermer();
  });

  test("fermer un onglet libère sa connexion", async () => {
    // La limite est de 20 par compte : 30 ouvertures successives la dépasseraient.
    for (let i = 0; i < 30; i++) {
      const f = await suivre(comptes.ben);
      assert.equal(f.status, 200, `ouverture n° ${i + 1}`);
      f.fermer();
      await pause(15);
    }
    const ensemble = [];
    for (let i = 0; i < 20; i++) ensemble.push(await suivre(comptes.ben));
    assert.ok(ensemble.every((f) => f.status === 200));
    assert.equal((await suivre(comptes.ben)).status, 429);
    for (const f of ensemble) f.fermer();
    await pause();
  });

  test("rôle changé, puis accès retiré : signalé et coupé aussitôt", async () => {
    const ben = await suivre(comptes.ben);
    const role = await apres(ben, () =>
      comptes.ana.api(`/espaces/${equipe}/membres/${comptes.ben.id}`, {
        method: "PATCH",
        body: { role: "lecteur" },
      }),
    );
    assert.deepEqual(role[0], { type: "acces", role: "lecteur" });
    const retrait = await apres(ben, () =>
      comptes.ana.api(`/espaces/${equipe}/membres/${comptes.ben.id}`, { method: "DELETE" }),
    );
    assert.deepEqual(retrait, [{ type: "acces", role: null }]);
    assert.equal(ben.fini, true, "la connexion est fermée");
    const ensuite = await apres(ben, () =>
      ici(comptes.ana)("/data/tasks", { body: { title: "Après son départ" } }),
    );
    assert.deepEqual(ensuite, []);
  });
});
