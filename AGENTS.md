# Notes pour les agents

- Application autonome : TanStack Start (React) + API maison sous `/api/*`
  (`src/server/api.ts`) + base SQLite embarquée (`src/server/db.ts`, `node:sqlite`).
- Le code de `src/server/` ne doit jamais être importé statiquement depuis le front :
  il est chargé dynamiquement par `src/routes/api/$.ts` (protection activée dans `vite.config.ts`).
- Schéma : ajouter une migration à la fin de `MIGRATIONS` dans `src/server/db.ts`,
  ne jamais modifier une migration existante. Mettre à jour `src/server/tables.ts`
  (colonnes autorisées) et `src/lib/db-types.ts` (types front).
- Serveur MCP : `src/server/mcp.ts` génère ses outils depuis `TABLES` ; une nouvelle colonne y
  apparaît d'elle-même, une description se précise dans `DOCS`. Authentification par jeton
  (`api_tokens`), jamais par cookie.
- Espaces : toute donnée métier appartient à un espace (`workspace_id`), jamais à un compte.
  Les droits (lecteur, finances réservées aux propriétaires) se décident dans `src/server/tables.ts`
  (`acces`, `COLONNES_FINANCES`) et `src/server/espaces.ts` ; le front ne fait que masquer.
- Direct : toute écriture qui change ce que voient les collègues appelle `publier` (`src/server/bus.ts`)
  — déjà fait pour les fiches dans `tables.ts`. Une annonce ne contient jamais de données. Un
  dialogue d'édition passe par `useFicheOuverte` et `champsModifies`.
- En-têtes de sécurité : `src/lib/securite.ts`, posés par `src/start.ts`. La politique de contenu
  n'autorise que les scripts du serveur (nonce par requête) : pas de script ni de gestionnaire
  `on…=` en ligne, et tout domaine externe (police, image) doit y être déclaré.
- Vérifier avec `npm run lint`, `npm run typecheck`, `npm run build` puis `npm test`.
