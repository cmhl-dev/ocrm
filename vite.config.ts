import { defineConfig, loadEnv } from "vite";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";

/**
 * Build autonome : `vite build` produit un serveur Node complet dans
 * `.output/` (lancé par `npm start`), sans dépendance à une plateforme
 * d'hébergement particulière. Le même artefact tourne en local, dans Docker
 * ou sur n'importe quel VPS.
 */
export default defineConfig(({ command, mode }) => {
  // En développement, le code serveur lit sa configuration dans `.env`
  // (DATABASE_PATH, SIGNUP_ENABLED…). Les variables déjà présentes dans
  // l'environnement gardent la priorité. En production, c'est `npm start`
  // qui charge ce fichier (`node --env-file-if-exists`).
  for (const [cle, valeur] of Object.entries(loadEnv(mode, process.cwd(), ""))) {
    process.env[cle] ??= valeur;
  }

  return {
    server: {
      port: Number(process.env["PORT"] ?? 3000),
    },
    css: { transformer: "lightningcss" },
    resolve: {
      alias: { "@": path.resolve(process.cwd(), "src") },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
    plugins: [
      tailwindcss(),
      tanstackStart({
        // Le point d'entrée serveur est `src/server.ts` (enveloppe d'erreurs SSR).
        server: { entry: "server" },
        // Tout ce qui vit dans `src/server/` (base SQLite, mots de passe…) ne
        // doit jamais finir dans le bundle navigateur.
        importProtection: {
          behavior: "error",
          client: { files: ["**/src/server/**"] },
        },
      }),
      ...(command === "build"
        ? [
            nitro({
              preset: "node-server",
              // Scripts et styles servis compressés, même sans reverse proxy :
              // trois à quatre fois moins à télécharger à la première visite.
              compressPublicAssets: { gzip: true, brotli: true },
              // Les fichiers statiques (scripts, styles, icônes) sont servis
              // sans passer par l'application : on leur pose ici l'en-tête qui
              // interdit au navigateur de deviner un autre type de contenu.
              routeRules: { "/**": { headers: { "x-content-type-options": "nosniff" } } },
            }),
          ]
        : []),
      viteReact(),
    ],
  };
});
