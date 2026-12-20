#!/usr/bin/env node
/**
 * Outil d'administration en ligne de commande.
 *
 *   npm run admin -- users                          liste les comptes
 *   npm run admin -- create-user <email> <mdp>      crée un compte (même inscriptions fermées)
 *   npm run admin -- reset-link <email>             génère un lien de réinitialisation (1 h)
 *   npm run admin -- delete-user <email>            supprime un compte et ses données personnelles
 *   npm run admin -- spaces                         liste les espaces et leurs membres
 *
 * Avec Docker : docker compose exec -u node crm node scripts/admin.mjs <commande> …
 *
 * Variables lues : DATABASE_PATH (défaut ./data/crm.sqlite) et APP_URL (adresse
 * publique de l'application, pour construire le lien ; défaut http://localhost:3000).
 * L'application doit avoir démarré au moins une fois (création du schéma).
 */
const SCHEMA_ATTENDU = 3;
import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes, randomUUID, scryptSync } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";

const file = path.resolve(process.env.DATABASE_PATH ?? "./data/crm.sqlite");
const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const [command, ...args] = process.argv.slice(2);

function fail(message) {
  console.error(`Erreur : ${message}`);
  process.exit(1);
}

if (!command || command === "help" || command === "--help") {
  console.log(`Commandes :
  users                         liste les comptes
  spaces                        liste les espaces et leurs membres
  create-user <email> <mdp>     crée un compte
  reset-link <email>            génère un lien de réinitialisation du mot de passe (1 h)
  delete-user <email>           supprime un compte et toutes ses données`);
  process.exit(0);
}

if (!existsSync(file))
  fail(`base introuvable (${file}). Démarrez l'application une première fois.`);

const db = new DatabaseSync(file);
db.exec("PRAGMA foreign_keys = ON");
db.exec("PRAGMA busy_timeout = 5000");

const { user_version } = db.prepare("PRAGMA user_version").get();
if (user_version < SCHEMA_ATTENDU) {
  fail("base à un ancien schéma : démarrez l'application une fois pour la mettre à jour.");
}

const sha256 = (v) => createHash("sha256").update(v).digest("hex");
const findUser = (email) =>
  db.prepare("SELECT id, email FROM users WHERE email = ?").get(
    String(email ?? "")
      .trim()
      .toLowerCase(),
  );

switch (command) {
  case "users": {
    const rows = db
      .prepare(
        `SELECT u.email, u.created_at, p.first_name, p.last_name,
                (SELECT COUNT(*) FROM memberships m WHERE m.user_id = u.id) AS espaces,
                (SELECT COUNT(*) FROM contacts c JOIN workspaces w ON w.id = c.workspace_id
                   JOIN memberships m ON m.workspace_id = w.id
                   WHERE m.user_id = u.id AND w.kind = 'personnel') AS contacts
         FROM users u LEFT JOIN profiles p ON p.id = u.id ORDER BY u.created_at`,
      )
      .all();
    if (rows.length === 0) console.log("Aucun compte.");
    for (const r of rows) {
      const nom = `${r.first_name ?? ""} ${r.last_name ?? ""}`.trim();
      console.log(
        `${r.email}\t${nom || "-"}\t${r.espaces} espace(s)\t${r.contacts} contact(s) perso\tcréé le ${r.created_at.slice(0, 10)}`,
      );
    }
    break;
  }

  case "create-user": {
    const [email, password] = args;
    if (!email || !password) fail("usage : create-user <email> <mot de passe>");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) fail("adresse e-mail invalide");
    if (password.length < 8) fail("mot de passe trop court (8 caractères minimum)");
    if (findUser(email)) fail("un compte existe déjà avec cette adresse");
    const salt = randomBytes(16);
    const key = scryptSync(password, salt, 64);
    const hash = `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
    const id = randomUUID();
    const now = new Date().toISOString();
    const normalized = email.trim().toLowerCase();
    db.exec("BEGIN");
    try {
      db.prepare(
        "INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
      ).run(id, normalized, hash, now);
      db.prepare(
        "INSERT INTO profiles (id, email, created_at, updated_at) VALUES (?, ?, ?, ?)",
      ).run(id, normalized, now, now);
      // Chaque compte a son espace personnel, dont il est propriétaire.
      const espace = randomUUID();
      db.prepare(
        "INSERT INTO workspaces (id, name, kind, created_at) VALUES (?, 'Espace personnel', 'personnel', ?)",
      ).run(espace, now);
      db.prepare(
        "INSERT INTO memberships (workspace_id, user_id, role, joined_at) VALUES (?, ?, 'proprietaire', ?)",
      ).run(espace, id, now);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      fail(e instanceof Error ? e.message : String(e));
    }
    console.log(`Compte créé : ${normalized}`);
    break;
  }

  case "reset-link": {
    const user = findUser(args[0]);
    if (!user) fail("aucun compte avec cette adresse");
    const token = randomBytes(32).toString("base64url");
    const expires = new Date(Date.now() + 60 * 60_000).toISOString();
    db.prepare(
      "INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
    ).run(sha256(token), user.id, expires);
    console.log(`Lien de réinitialisation pour ${user.email} (valable 1 h) :`);
    console.log(`${appUrl}/reinitialiser-mot-de-passe?token=${token}`);
    break;
  }

  case "delete-user": {
    const user = findUser(args[0]);
    if (!user) fail("aucun compte avec cette adresse");
    // Même règle que dans l'application : une équipe garde un propriétaire.
    const bloquants = db
      .prepare(
        `SELECT w.name FROM memberships m JOIN workspaces w ON w.id = m.workspace_id
         WHERE m.user_id = ? AND m.role = 'proprietaire' AND w.kind = 'equipe'
           AND (SELECT COUNT(*) FROM memberships o WHERE o.workspace_id = w.id AND o.role = 'proprietaire') = 1
           AND (SELECT COUNT(*) FROM memberships o WHERE o.workspace_id = w.id) > 1`,
      )
      .all(user.id);
    if (bloquants.length > 0) {
      fail(
        `seul propriétaire de : ${bloquants.map((b) => b.name).join(", ")}. ` +
          "Nommez un autre propriétaire dans l'application avant de supprimer ce compte.",
      );
    }
    db.exec("BEGIN");
    try {
      db.prepare(
        `DELETE FROM workspaces WHERE id IN (
           SELECT m.workspace_id FROM memberships m WHERE m.user_id = ?
             AND (SELECT COUNT(*) FROM memberships o WHERE o.workspace_id = m.workspace_id) = 1)`,
      ).run(user.id);
      db.prepare("DELETE FROM users WHERE id = ?").run(user.id);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      fail(e instanceof Error ? e.message : String(e));
    }
    console.log(`Compte supprimé : ${user.email}`);
    break;
  }

  case "spaces": {
    const espaces = db
      .prepare("SELECT id, name, kind FROM workspaces ORDER BY kind DESC, name")
      .all();
    if (espaces.length === 0) console.log("Aucun espace.");
    for (const e of espaces) {
      const membres = db
        .prepare(
          `SELECT u.email, m.role FROM memberships m JOIN users u ON u.id = m.user_id
           WHERE m.workspace_id = ? ORDER BY m.role = 'proprietaire' DESC, u.email`,
        )
        .all(e.id);
      const { n } = db
        .prepare("SELECT COUNT(*) AS n FROM contacts WHERE workspace_id = ?")
        .get(e.id);
      console.log(`${e.kind === "equipe" ? "Équipe" : "Personnel"}\t${e.name}\t${n} contact(s)`);
      for (const m of membres) console.log(`  ${m.role}\t${m.email}`);
    }
    break;
  }

  default:
    fail(`commande inconnue « ${command} ». Lancez « npm run admin -- help ».`);
}
