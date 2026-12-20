/**
 * Base de données SQLite embarquée.
 *
 * Un seul fichier (`DATABASE_PATH`, par défaut `./data/crm.sqlite`) contient
 * tout : comptes, sessions et données métier. Sauvegarder l'application, c'est
 * copier ce fichier. Aucune dépendance native : on s'appuie sur `node:sqlite`,
 * intégré à Node.js depuis la 22.13.
 */
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";

/**
 * Migrations successives, appliquées dans l'ordre et une seule fois.
 * `PRAGMA user_version` mémorise la dernière appliquée.
 * Ne jamais modifier une migration publiée : en ajouter une nouvelle.
 */
const MIGRATIONS: string[] = [
  /* 1 — schéma initial, équivalent du schéma de la version hébergée */ `
  CREATE TABLE users (
    id            TEXT PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL
  );

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX sessions_user_idx ON sessions(user_id);

  CREATE TABLE password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE profiles (
    id                    TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    first_name            TEXT NOT NULL DEFAULT '',
    last_name             TEXT NOT NULL DEFAULT '',
    business_name         TEXT NOT NULL DEFAULT '',
    email                 TEXT NOT NULL DEFAULT '',
    weekly_capacity_hours INTEGER NOT NULL DEFAULT 35
      CHECK (weekly_capacity_hours BETWEEN 1 AND 90),
    created_at            TEXT NOT NULL,
    updated_at            TEXT NOT NULL
  );

  CREATE TABLE contacts (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    first_name TEXT NOT NULL DEFAULT '',
    last_name  TEXT NOT NULL DEFAULT '',
    company    TEXT,
    job_title  TEXT,
    email      TEXT,
    phone      TEXT,
    address    TEXT,
    website    TEXT,
    category   TEXT NOT NULL DEFAULT 'autre',
    tags       TEXT NOT NULL DEFAULT '[]',
    notes      TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX contacts_user_idx ON contacts(user_id);

  CREATE TABLE projects (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name         TEXT NOT NULL,
    description  TEXT,
    contact_id   TEXT REFERENCES contacts(id) ON DELETE SET NULL,
    status       TEXT NOT NULL DEFAULT 'en_cours',
    color        INTEGER NOT NULL DEFAULT 0 CHECK (color BETWEEN 0 AND 5),
    starts_on    TEXT,
    due_on       TEXT,
    completed_on TEXT,
    budget_ht    REAL CHECK (budget_ht IS NULL OR budget_ht >= 0),
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL
  );
  CREATE INDEX projects_user_idx ON projects(user_id, status, due_on);

  CREATE TABLE events (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    description TEXT,
    starts_at   TEXT NOT NULL,
    ends_at     TEXT NOT NULL,
    all_day     INTEGER NOT NULL DEFAULT 0,
    location    TEXT,
    type        TEXT NOT NULL DEFAULT 'rdv_client',
    status      TEXT NOT NULL DEFAULT 'confirme',
    contact_id  TEXT REFERENCES contacts(id) ON DELETE SET NULL,
    project_id  TEXT REFERENCES projects(id) ON DELETE SET NULL,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
  );
  CREATE INDEX events_user_start_idx ON events(user_id, starts_at);

  CREATE TABLE tasks (
    id                TEXT PRIMARY KEY,
    user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title             TEXT NOT NULL,
    description       TEXT,
    due_date          TEXT,
    priority          TEXT NOT NULL DEFAULT 'moyenne',
    status            TEXT NOT NULL DEFAULT 'a_faire',
    position          REAL NOT NULL DEFAULT 0,
    estimated_minutes INTEGER CHECK (estimated_minutes IS NULL OR estimated_minutes > 0),
    contact_id        TEXT REFERENCES contacts(id) ON DELETE SET NULL,
    project_id        TEXT REFERENCES projects(id) ON DELETE SET NULL,
    completed_at      TEXT,
    created_at        TEXT NOT NULL,
    updated_at        TEXT NOT NULL
  );
  CREATE INDEX tasks_user_due_idx ON tasks(user_id, due_date);

  CREATE TABLE transactions (
    id             TEXT PRIMARY KEY,
    user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    direction      TEXT NOT NULL DEFAULT 'recu',
    amount         REAL NOT NULL DEFAULT 0,
    currency       TEXT NOT NULL DEFAULT 'EUR',
    label          TEXT NOT NULL,
    description    TEXT,
    category       TEXT NOT NULL DEFAULT 'autre',
    payment_method TEXT,
    occurred_on    TEXT NOT NULL,
    contact_id     TEXT REFERENCES contacts(id) ON DELETE SET NULL,
    project_id     TEXT REFERENCES projects(id) ON DELETE SET NULL,
    created_at     TEXT NOT NULL,
    updated_at     TEXT NOT NULL
  );
  CREATE INDEX transactions_user_date_idx ON transactions(user_id, occurred_on);
  `,

  /* 2 — jetons d'accès pour les agents IA (serveur MCP) */ `
  CREATE TABLE api_tokens (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name         TEXT NOT NULL,
    token_hash   TEXT NOT NULL UNIQUE,
    -- Derniers caractères du jeton, pour le reconnaître dans la liste.
    hint         TEXT NOT NULL,
    scope        TEXT NOT NULL DEFAULT 'write' CHECK (scope IN ('read', 'write')),
    created_at   TEXT NOT NULL,
    last_used_at TEXT
  );
  CREATE INDEX api_tokens_user_idx ON api_tokens(user_id);
  `,

  /* 3 — espaces d'équipe : chaque fiche appartient à un espace, plus à un compte.
     Reprise : chaque compte reçoit un espace personnel qui porte le même
     identifiant que lui, si bien que workspace_id = ancien user_id. */ `
  CREATE TABLE workspaces (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    kind       TEXT NOT NULL CHECK (kind IN ('personnel', 'equipe')),
    created_at TEXT NOT NULL
  );

  CREATE TABLE memberships (
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role         TEXT NOT NULL CHECK (role IN ('proprietaire', 'membre', 'lecteur')),
    joined_at    TEXT NOT NULL,
    PRIMARY KEY (workspace_id, user_id)
  );
  CREATE INDEX memberships_user_idx ON memberships(user_id);

  CREATE TABLE invitations (
    id           TEXT PRIMARY KEY,
    token_hash   TEXT NOT NULL UNIQUE,
    hint         TEXT NOT NULL,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    role         TEXT NOT NULL CHECK (role IN ('proprietaire', 'membre', 'lecteur')),
    created_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at   TEXT NOT NULL,
    expires_at   TEXT NOT NULL,
    used_at      TEXT,
    used_by      TEXT REFERENCES users(id) ON DELETE SET NULL
  );
  CREATE INDEX invitations_workspace_idx ON invitations(workspace_id);

  INSERT INTO workspaces (id, name, kind, created_at)
    SELECT id, 'Espace personnel', 'personnel', created_at FROM users;
  INSERT INTO memberships (workspace_id, user_id, role, joined_at)
    SELECT id, id, 'proprietaire', created_at FROM users;

  CREATE TABLE new_contacts (
    id           TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    first_name   TEXT NOT NULL DEFAULT '',
    last_name    TEXT NOT NULL DEFAULT '',
    company      TEXT,
    job_title    TEXT,
    email        TEXT,
    phone        TEXT,
    address      TEXT,
    website      TEXT,
    category     TEXT NOT NULL DEFAULT 'autre',
    tags         TEXT NOT NULL DEFAULT '[]',
    notes        TEXT,
    created_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
    updated_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL
  );
  INSERT INTO new_contacts
    SELECT id, user_id, first_name, last_name, company, job_title, email, phone, address,
           website, category, tags, notes, user_id, user_id, created_at, updated_at
    FROM contacts;

  CREATE TABLE new_projects (
    id           TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name         TEXT NOT NULL,
    description  TEXT,
    contact_id   TEXT REFERENCES contacts(id) ON DELETE SET NULL,
    status       TEXT NOT NULL DEFAULT 'en_cours',
    color        INTEGER NOT NULL DEFAULT 0 CHECK (color BETWEEN 0 AND 5),
    starts_on    TEXT,
    due_on       TEXT,
    completed_on TEXT,
    budget_ht    REAL CHECK (budget_ht IS NULL OR budget_ht >= 0),
    created_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
    updated_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL
  );
  INSERT INTO new_projects
    SELECT id, user_id, name, description, contact_id, status, color, starts_on, due_on,
           completed_on, budget_ht, user_id, user_id, created_at, updated_at
    FROM projects;

  CREATE TABLE new_events (
    id           TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    title        TEXT NOT NULL,
    description  TEXT,
    starts_at    TEXT NOT NULL,
    ends_at      TEXT NOT NULL,
    all_day      INTEGER NOT NULL DEFAULT 0,
    location     TEXT,
    type         TEXT NOT NULL DEFAULT 'rdv_client',
    status       TEXT NOT NULL DEFAULT 'confirme',
    contact_id   TEXT REFERENCES contacts(id) ON DELETE SET NULL,
    project_id   TEXT REFERENCES projects(id) ON DELETE SET NULL,
    assigned_to  TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
    updated_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL
  );
  INSERT INTO new_events
    SELECT id, user_id, title, description, starts_at, ends_at, all_day, location, type,
           status, contact_id, project_id, NULL, user_id, user_id, created_at, updated_at
    FROM events;

  CREATE TABLE new_tasks (
    id                TEXT PRIMARY KEY,
    workspace_id      TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    title             TEXT NOT NULL,
    description       TEXT,
    due_date          TEXT,
    priority          TEXT NOT NULL DEFAULT 'moyenne',
    status            TEXT NOT NULL DEFAULT 'a_faire',
    position          REAL NOT NULL DEFAULT 0,
    estimated_minutes INTEGER CHECK (estimated_minutes IS NULL OR estimated_minutes > 0),
    contact_id        TEXT REFERENCES contacts(id) ON DELETE SET NULL,
    project_id        TEXT REFERENCES projects(id) ON DELETE SET NULL,
    assigned_to       TEXT REFERENCES users(id) ON DELETE SET NULL,
    completed_at      TEXT,
    created_by        TEXT REFERENCES users(id) ON DELETE SET NULL,
    updated_by        TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at        TEXT NOT NULL,
    updated_at        TEXT NOT NULL
  );
  INSERT INTO new_tasks
    SELECT id, user_id, title, description, due_date, priority, status, position,
           estimated_minutes, contact_id, project_id, NULL, completed_at, user_id, user_id,
           created_at, updated_at
    FROM tasks;

  CREATE TABLE new_transactions (
    id             TEXT PRIMARY KEY,
    workspace_id   TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    direction      TEXT NOT NULL DEFAULT 'recu',
    amount         REAL NOT NULL DEFAULT 0,
    currency       TEXT NOT NULL DEFAULT 'EUR',
    label          TEXT NOT NULL,
    description    TEXT,
    category       TEXT NOT NULL DEFAULT 'autre',
    payment_method TEXT,
    occurred_on    TEXT NOT NULL,
    contact_id     TEXT REFERENCES contacts(id) ON DELETE SET NULL,
    project_id     TEXT REFERENCES projects(id) ON DELETE SET NULL,
    created_by     TEXT REFERENCES users(id) ON DELETE SET NULL,
    updated_by     TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at     TEXT NOT NULL,
    updated_at     TEXT NOT NULL
  );
  INSERT INTO new_transactions
    SELECT id, user_id, direction, amount, currency, label, description, category,
           payment_method, occurred_on, contact_id, project_id, user_id, user_id,
           created_at, updated_at
    FROM transactions;

  DROP TABLE transactions;
  DROP TABLE tasks;
  DROP TABLE events;
  DROP TABLE projects;
  DROP TABLE contacts;
  ALTER TABLE new_contacts RENAME TO contacts;
  ALTER TABLE new_projects RENAME TO projects;
  ALTER TABLE new_events RENAME TO events;
  ALTER TABLE new_tasks RENAME TO tasks;
  ALTER TABLE new_transactions RENAME TO transactions;

  CREATE INDEX contacts_workspace_idx ON contacts(workspace_id);
  CREATE INDEX projects_workspace_idx ON projects(workspace_id, status, due_on);
  CREATE INDEX events_workspace_start_idx ON events(workspace_id, starts_at);
  CREATE INDEX tasks_workspace_due_idx ON tasks(workspace_id, due_date);
  CREATE INDEX tasks_assigned_idx ON tasks(assigned_to) WHERE assigned_to IS NOT NULL;
  CREATE INDEX events_assigned_idx ON events(assigned_to) WHERE assigned_to IS NOT NULL;
  CREATE INDEX transactions_workspace_date_idx ON transactions(workspace_id, occurred_on);

  ALTER TABLE api_tokens ADD COLUMN workspace_id TEXT REFERENCES workspaces(id) ON DELETE CASCADE;
  UPDATE api_tokens SET workspace_id = user_id;
  `,
];

function migrate(db: DatabaseSync) {
  const row = db.prepare("PRAGMA user_version").get() as { user_version: number };
  if (row.user_version >= MIGRATIONS.length) return;
  // Les migrations reconstruisent des tables : les clés étrangères sont
  // suspendues le temps de l'opération (sans quoi supprimer l'ancienne table
  // délierait les fiches qui y renvoient), puis contrôlées à la fin.
  db.exec("PRAGMA foreign_keys = OFF");
  for (let v = row.user_version; v < MIGRATIONS.length; v++) {
    db.exec("BEGIN");
    try {
      db.exec(MIGRATIONS[v]!);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      // Contrôle final avant de valider : après le COMMIT, la base abîmée
      // serait considérée comme migrée et s'ouvrirait sans rien dire ensuite.
      if (v === MIGRATIONS.length - 1) {
        const orphelins = db.prepare("PRAGMA foreign_key_check").all();
        if (orphelins.length > 0) {
          throw new Error(`Migration annulée : ${orphelins.length} lien(s) invalide(s).`);
        }
      }
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      db.exec("PRAGMA foreign_keys = ON");
      throw e;
    }
  }
  db.exec("PRAGMA foreign_keys = ON");
}

export function databasePath() {
  return path.resolve(process.env["DATABASE_PATH"] ?? "./data/crm.sqlite");
}

let instance: DatabaseSync | undefined;

/** Connexion unique, ouverte et migrée au premier appel. */
export function db(): DatabaseSync {
  if (instance) return instance;
  const file = databasePath();
  mkdirSync(path.dirname(file), { recursive: true });
  const conn = new DatabaseSync(file);
  try {
    conn.exec("PRAGMA journal_mode = WAL");
    conn.exec("PRAGMA busy_timeout = 5000");
    migrate(conn);
    conn.exec("PRAGMA foreign_keys = ON");
  } catch (e) {
    conn.close();
    throw e;
  }
  instance = conn;
  return conn;
}

/** Exécute `fn` dans une transaction ; annule tout en cas d'erreur. */
export function transaction<T>(fn: () => T): T {
  const conn = db();
  conn.exec("BEGIN");
  try {
    const result = fn();
    conn.exec("COMMIT");
    return result;
  } catch (e) {
    conn.exec("ROLLBACK");
    throw e;
  }
}

export const now = () => new Date().toISOString();
