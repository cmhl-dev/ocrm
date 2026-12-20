# Contribuer

Les tickets et les propositions de modification sont les bienvenus, en français ou en anglais.

1. Installez Node.js 22.13 ou plus récent, puis `npm install` et `npm run dev`.
2. Lisez [AGENTS.md](AGENTS.md) : il résume les règles d'architecture (code serveur jamais importé
   depuis le front, migrations ajoutées à la fin et jamais modifiées, droits décidés côté serveur).
3. Ajoutez un test pour tout changement de comportement de l'API (`tests/api.test.mjs`) ou d'une
   règle de calcul (`tests/regles.test.mjs`).
4. Avant de proposer votre modification, vérifiez que tout passe :

```sh
npm run lint
npm run typecheck
npm run build
npm test
```

`npm run format` corrige la mise en forme.

Pour une faille de sécurité, suivez [SECURITY.md](SECURITY.md) plutôt que d'ouvrir un ticket.

En proposant une modification, vous acceptez qu'elle soit distribuée sous licence [MIT](LICENSE).
