/**
 * Capture les écrans de l'application au format bureau, pour la vidéo de
 * présentation (`src/Presentation.tsx`).
 *
 *   npm run captures:bureau
 *
 * Prérequis : l'application tourne (APP_URL, par défaut http://localhost:3000).
 * On passe par le mode démo : jeu de données fictives, aucun compte. Les
 * fichiers atterrissent dans public/app-bureau-*.png.
 */
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ICI = dirname(fileURLToPath(import.meta.url));
const PUBLIC = resolve(ICI, "..", "public");
const BASE = process.env.APP_URL ?? "http://localhost:3000";

const CHROME = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((c) => c && existsSync(c));
if (!CHROME) throw new Error("Chrome introuvable : indiquez son chemin dans CHROME_PATH.");

/** Fenêtre 16:10 en double densité : nette une fois agrandie dans la vidéo. */
const VIEWPORT = { width: 1440, height: 900, deviceScaleFactor: 2 };

const ECRANS = [
  { fichier: "tableau-de-bord", route: "/tableau-de-bord", attendre: "Solde du mois" },
  { fichier: "agenda", route: "/agenda", attendre: "Agenda", clic: "semaine" },
  { fichier: "contacts", route: "/contacts", attendre: "Contacts" },
  { fichier: "taches", route: "/taches", attendre: "Tâches", clic: "Kanban" },
  { fichier: "plan-de-charge", route: "/plan-de-charge", attendre: "Plan de charge" },
  { fichier: "finances", route: "/finances", attendre: "Solde" },
];

const attendreTexte = (page, texte, delai = 15000) =>
  page.waitForFunction(
    (t) => document.body.innerText.toLowerCase().includes(t.toLowerCase()),
    { timeout: delai },
    texte,
  );

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const navigateur = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--hide-scrollbars", "--force-color-profile=srgb"],
});

await mkdir(PUBLIC, { recursive: true });
const page = await navigateur.newPage();
await page.setViewport(VIEWPORT);

// Thème clair, guide de démarrage et invitation à installer écartés : ils
// n'ont pas leur place dans une présentation.
await page.evaluateOnNewDocument(() => {
  localStorage.setItem("ocrm-theme", "light");
  localStorage.setItem("ocrm:demarrage-masque", "1");
  localStorage.setItem("ocrm:install-dismissed", String(Date.now()));
});

// Le premier passage arme le mode démo ; les suivants réutilisent l'onglet.
await page.goto(`${BASE}/demo?vers=/tableau-de-bord`, { waitUntil: "networkidle2" });
await attendreTexte(page, "Bonjour").catch(() => attendreTexte(page, "Bonsoir"));

for (const e of ECRANS) {
  await page.goto(`${BASE}${e.route}`, { waitUntil: "networkidle2" });
  await attendreTexte(page, e.attendre).catch(() => {
    console.warn(`  ⚠︎ « ${e.attendre} » introuvable sur ${e.route}, capture quand même`);
  });
  if (e.clic) {
    await page.evaluate((libelle) => {
      const bouton = [...document.querySelectorAll("main button")].find(
        (b) => b.textContent.trim().toLowerCase() === libelle.toLowerCase(),
      );
      bouton?.click();
    }, e.clic);
  }
  // Le bandeau « Mode démonstration » décalerait toute la mise en page.
  await page.evaluate(() => document.querySelector('[class*="bg-terre/15"]')?.remove());
  // Laisse les animations d'entrée se poser avant de figer l'image.
  await pause(1100);
  await page.screenshot({ path: resolve(PUBLIC, `app-bureau-${e.fichier}.png`), fullPage: true });
  console.log(`  app-bureau-${e.fichier}.png`);
}

await navigateur.close();
console.log("\nCaptures écrites dans public/.");
