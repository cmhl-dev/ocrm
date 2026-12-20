/**
 * Génère `base-v2.sqlite` : une base au schéma 2 (avant les espaces d'équipe),
 * remplie par la version de l'application qui précède la migration 3.
 *
 * Ce script a servi une fois, avec le build de cette version-là ; il est
 * conservé pour mémoire. Le test de migration démarre la version actuelle sur
 * une copie de cette base et vérifie que chaque compte retrouve ses données.
 *
 *   node tests/fixtures/generer-base-v2.mjs   (avec le build de la version 2)
 */
import { spawn } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ici = path.dirname(fileURLToPath(import.meta.url));
const racine = path.resolve(ici, "..", "..");
const fichier = path.join(ici, "base-v2.sqlite");
for (const f of [fichier, `${fichier}-wal`, `${fichier}-shm`]) if (existsSync(f)) rmSync(f);

const port = 3499;
const base = `http://127.0.0.1:${port}`;
const proc = spawn(
  process.execPath,
  ["--disable-warning=ExperimentalWarning", path.join(racine, ".output/server/index.mjs")],
  {
    cwd: racine,
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DATABASE_PATH: fichier },
    stdio: "ignore",
  },
);

function client() {
  let cookie = "";
  return async (chemin, body, method) => {
    const res = await fetch(`${base}/api${chemin}`, {
      method: method ?? (body === undefined ? "GET" : "POST"),
      headers: {
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(cookie ? { cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const recu = res.headers.get("set-cookie");
    if (recu) cookie = recu.split(";")[0];
    const texte = await res.text();
    if (!res.ok) throw new Error(`${chemin} → ${res.status} ${texte}`);
    return texte ? JSON.parse(texte) : null;
  };
}

try {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) break;
    } catch {
      /* démarrage */
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  const comptes = [
    { email: "ana@reference.fr", password: "motdepasse-ana", first_name: "Ana", nom: "Ana" },
    { email: "ben@reference.fr", password: "motdepasse-ben", first_name: "Ben", nom: "Ben" },
  ];
  for (const c of comptes) {
    const api = client();
    await api("/auth/register", c);
    await api("/profile", { business_name: `Studio ${c.nom}`, weekly_capacity_hours: 30 }, "PATCH");
    const contact = await api("/data/contacts", {
      first_name: `Client de ${c.nom}`,
      category: "client",
      tags: ["vip"],
    });
    const projet = await api("/data/projects", {
      name: `Projet de ${c.nom}`,
      contact_id: contact.id,
      budget_ht: 1000,
    });
    await api("/data/tasks", {
      title: `Tâche de ${c.nom}`,
      contact_id: contact.id,
      project_id: projet.id,
      due_date: "2026-12-24",
      estimated_minutes: 90,
    });
    await api("/data/events", {
      title: `RDV de ${c.nom}`,
      starts_at: "2026-12-24T09:00:00.000Z",
      ends_at: "2026-12-24T10:00:00.000Z",
      contact_id: contact.id,
      project_id: projet.id,
    });
    await api("/data/transactions", {
      label: `Acompte de ${c.nom}`,
      amount: 400,
      direction: "recu",
      occurred_on: "2026-12-10",
      project_id: projet.id,
    });
    const { token } = await api("/tokens", { name: `Agent de ${c.nom}`, scope: "read" });
    console.log(`${c.email} ${token}`);
  }
} finally {
  proc.kill();
}
