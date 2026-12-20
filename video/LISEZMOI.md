# Vidéo de présentation d'OCRM

Vidéo paysage 1920×1080, 52 s, 30 i/s, en motion design : ouverture, outils
épars qui se rassemblent, tableau de bord, défilé de cinq modules, équipe en
direct, atouts, final. Les écrans sont de vraies captures de l'application.

```bash
# 1. L'application tourne (npm run dev à la racine), puis :
npm ci                                           # une fois : installe Remotion
APP_URL=http://localhost:3000 npm run captures   # → public/app-bureau-*.png
npm run musique                                  # → public/musique-presentation.wav
npm run build                                    # → out/ocrm-presentation.mp4
npm run dev                                      # studio Remotion, pour retoucher en direct
```

Pour rendre avec le Chrome déjà installé plutôt que d'en télécharger un, ajoutez
`--browser-executable="C:/Program Files/Google/Chrome/Application/chrome.exe"`.

| Fichier                       | Contenu                                                          |
| ----------------------------- | ---------------------------------------------------------------- |
| `src/Presentation.tsx`        | Les sept scènes et leurs animations                              |
| `src/theme.ts`                | `PRESENTATION` (durées) et `MODULES` (titres, phrases, captures) |
| `scripts/captures-bureau.mjs` | Captures des écrans, en mode démo                                |
| `scripts/musique.mjs`         | Bande-son synthétisée, libre de droits                           |

Changer un texte de module se fait dans `MODULES`. Changer une durée dans
`PRESENTATION` demande de recopier les repères en tête de `musique.mjs`.

## Dépendance à surveiller

TypeScript est fixé en 5.9.3. Remotion 4 utilise `typescript.sys`, qui n'existe
plus dans TypeScript 7 — une montée de version casserait le rendu.
