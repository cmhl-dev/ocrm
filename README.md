<div align="center">

<img src="public/favicon.svg" alt="" width="84" height="84">

# OCRM <sup>bêta</sup>

**Le mini-CRM auto-hébergé des indépendants et des petites équipes.**

Contacts, agenda, tâches, projets, plan de charge et finances au même endroit.<br>
Un seul processus Node.js, un seul fichier SQLite : vos données restent chez vous.

[![Statut : bêta](https://img.shields.io/badge/statut-b%C3%AAta-f59e0b)](#-ocrm-est-en-bêta)
[![CI](https://github.com/cmhl-dev/ocrm/actions/workflows/ci.yml/badge.svg)](https://github.com/cmhl-dev/ocrm/actions/workflows/ci.yml)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-7c5cf6)](LICENSE)
[![Node.js 22.13+](https://img.shields.io/badge/node-%E2%89%A5%2022.13-3f8f3f?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Docker](https://img.shields.io/badge/docker-pr%C3%AAt-2496ed?logo=docker&logoColor=white)](#-déploiement-sur-un-serveur)
[![MCP](https://img.shields.io/badge/agents%20IA-MCP-38a1f5)](#-agents-ia-mcp)

[Vidéo](#-ocrm-en-30-secondes) · [Démarrage rapide](#-démarrage-rapide) · [Fonctionnalités](#-fonctionnalités) ·
[Déploiement](#-déploiement-sur-un-serveur) · [Équipe](#-travailler-en-équipe) ·
[Agents IA](#-agents-ia-mcp) · [Contribuer](CONTRIBUTING.md)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/captures/sombre-tableau-de-bord.webp">
  <img src="docs/captures/tableau-de-bord.webp" alt="Tableau de bord d'OCRM : rendez-vous en cours, tâches en retard, trésorerie du mois et semaine à venir" width="900">
</picture>

<sub>Captures prises dans le mode démo, avec des données fictives.</sub>

</div>

> [!NOTE]
> **OCRM est en bêta** (version 1.0.0-beta.1) : les fonctions principales sont en place et testées,
> mais l'application peut encore évoluer et comporter des défauts.
> [Ce que cela implique](#-ocrm-est-en-bêta).

## 🎬 OCRM en 30 secondes

<div align="center">

<a href="docs/video/ocrm-presentation.mp4?raw=true">
  <img src="docs/video/apercu.webp" alt="Aperçu animé de la vidéo de présentation : tableau de bord, agenda, contacts, tâches, plan de charge et finances" width="880">
</a>

<sub>▶️ <a href="docs/video/ocrm-presentation.mp4?raw=true">Voir la vidéo complète</a> (27 s, avec le son, 4 Mo)</sub>

</div>

## 💡 Pourquoi OCRM

- 🗂️ **Tout-en-un** : clients, rendez-vous, tâches, projets et trésorerie sont reliés. Une tâche connaît son projet, un paiement connaît son client.
- 🔒 **Vos données chez vous** : aucun service externe ni compte cloud. Tout tient dans `data/crm.sqlite`, que vous sauvegardez d'une simple copie.
- 👥 **Pensé pour l'équipe** : espaces partagés, rôles, invitations par lien, attribution des tâches, et mises à jour en direct, sans recharger la page.
- 🤖 **Prêt pour les agents IA** : grâce au serveur MCP intégré, Claude ou tout client compatible consulte et met à jour le CRM, avec les droits de votre rôle.
- 📱 **Partout** : application installable (PWA) sur ordinateur et téléphone, mode clair et sombre, interface entièrement en français.

## ✨ Fonctionnalités

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/captures/agenda.webp" alt="Agenda en vue semaine">
      <p><b>Agenda</b> : vues mois, semaine et liste, rendez-vous liés à un contact ou à un projet, journées entières et événements sur plusieurs jours.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/captures/taches.webp" alt="Tâches en vue kanban">
      <p><b>Tâches</b> : liste ou kanban par glisser-déposer, priorités, échéances, estimation en heures, responsable et rattachement à un projet.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/captures/projets.webp" alt="Liste des projets avec avancement et montants encaissés">
      <p><b>Projets</b> : avancement, reste à faire, échéance, budget et montants déjà encaissés pour chaque projet.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/captures/plan-de-charge.webp" alt="Plan de charge sur huit semaines">
      <p><b>Plan de charge</b> : ce qui est déjà pris et ce qu'il reste, semaine par semaine, par personne ou pour toute l'équipe, avant de dire oui.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/captures/contacts.webp" alt="Répertoire des contacts">
      <p><b>Contacts</b> : clients, prospects, fournisseurs et partenaires, avec recherche, filtres et fiche détaillée.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/captures/finances.webp" alt="Finances : recettes, dépenses et solde">
      <p><b>Finances</b> : recettes et dépenses par catégorie, solde du mois et courbe de trésorerie, réservées aux propriétaires.</p>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="30%" valign="top"><img src="docs/captures/mobile-tableau-de-bord.webp" alt="Tableau de bord sur téléphone"></td>
    <td width="30%" valign="top"><img src="docs/captures/mobile-agenda.webp" alt="Agenda sur téléphone"></td>
    <td valign="middle">
      <b>Sur téléphone aussi</b><br><br>
      Installez OCRM depuis le navigateur comme une application. La navigation passe en bas de l'écran, et tout reste à portée de pouce.
    </td>
  </tr>
</table>

Et aussi :

- **Recherche globale** (<kbd>Ctrl</kbd> + <kbd>K</kbd>) dans les contacts, projets, rendez-vous et tâches.
- **Mode démo** sans compte, sur `/demo`, pour tout essayer avec des données fictives.
- **Export et import JSON** de toutes ses données depuis « Mon profil », pour changer d'installation.
- **Comptes multiples** : chacun a son espace personnel privé, en plus des espaces d'équipe.

## 🚀 Démarrage rapide

Il vous faut **Node.js 22.13 ou plus récent** (pour `node:sqlite`, intégré à Node), ou **Docker**.

```sh
git clone https://github.com/cmhl-dev/ocrm.git
cd ocrm
npm install
npm run dev
```

Ouvrez <http://localhost:3000> et créez votre compte : c'est prêt. La base est créée automatiquement
dans `./data/crm.sqlite`. Pour seulement jeter un œil, ouvrez <http://localhost:3000/demo>.

<details>
<summary><b>Version de production en local</b></summary>

```sh
npm run build
npm start
```

Pour y accéder depuis un téléphone ou un autre ordinateur du même réseau, ouvrez
`http://<ip-de-votre-machine>:3000`.

</details>

## 🌐 Déploiement sur un serveur

Sur le serveur (Debian ou Ubuntu avec Docker installé) :

```sh
git clone https://github.com/cmhl-dev/ocrm.git crm
cd crm
cp .env.example .env      # puis ajustez si besoin
docker compose up -d --build
```

Les données sont dans `./data/`. Par sécurité, l'application n'écoute que sur le serveur lui-même
(`http://127.0.0.1:3000`) : pour y accéder de l'extérieur, activez le HTTPS ci-dessous.

> [!IMPORTANT]
> Sur un serveur accessible publiquement, créez votre compte puis passez `SIGNUP_ENABLED=false`.
> Vos collègues rejoindront ensuite l'application par un lien d'invitation.

### HTTPS automatique avec un nom de domaine

1. Faites pointer votre domaine (enregistrement DNS `A`) vers l'IP du serveur.
2. Dans `.env`, renseignez `DOMAIN=crm.mondomaine.fr`, `APP_URL=https://crm.mondomaine.fr` et
   `TRUST_PROXY=true` (l'adresse des visiteurs est alors lue dans l'en-tête ajouté par Caddy).
3. Lancez avec le profil `https`, qui ajoute un reverse proxy Caddy et un certificat Let's Encrypt :

```sh
docker compose --profile https up -d --build
```

Seuls les ports 80 et 443 sont exposés. Laissez `CRM_BIND` à sa valeur par défaut : les ports
publiés par Docker contournent en général le pare-feu du serveur (ufw, firewalld).

<details>
<summary><b>Sans nom de domaine</b></summary>

Deux possibilités :

- un tunnel SSH depuis votre ordinateur, `ssh -L 3000:127.0.0.1:3000 utilisateur@serveur`, puis
  <http://localhost:3000> ;
- sur un réseau local de confiance seulement, `CRM_BIND=0.0.0.0` dans `.env` : l'application est
  alors ouverte à tous sur `http://<serveur>:3000`, mots de passe en clair compris.

</details>

<details>
<summary><b>Sans Docker</b></summary>

`npm ci && npm run build`, puis faites tourner `npm start` avec un gestionnaire de processus
(systemd, pm2…) derrière un reverse proxy (Caddy, Nginx). Avec Nginx, transmettez l'hôte d'origine
(`proxy_set_header Host $host;` et `proxy_set_header X-Forwarded-Proto $scheme;`), ajoutez
`proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` et mettez `TRUST_PROXY=true` et
`HOST=127.0.0.1`, pour que personne ne contourne le proxy.

</details>

<details>
<summary><b>Image Docker prête à l'emploi</b></summary>

La CI GitHub publie une image sur GitHub Container Registry à chaque push sur `main` :
`ghcr.io/cmhl-dev/ocrm:latest`. Pour l'utiliser au lieu de construire sur le serveur, remplacez
`build: .` par `image: ghcr.io/cmhl-dev/ocrm:latest` dans `docker-compose.yml`
(l'image est privée si le dépôt l'est : `docker login ghcr.io` d'abord).

</details>

### Configuration

Toutes les variables sont facultatives (voir [`.env.example`](.env.example)). Placez-les dans un
fichier `.env` à la racine : il est lu par `npm run dev`, `npm start`, `npm run admin` et Docker
Compose. Une variable déjà définie dans l'environnement garde la priorité.

<details>
<summary><b>Toutes les variables</b></summary>

| Variable         | Défaut                                         | Rôle                                                                                                                                                              |
| ---------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`           | `3000`                                         | Port d'écoute                                                                                                                                                     |
| `HOST`           | toutes                                         | Adresse d'écoute, sans Docker (`127.0.0.1` derrière un reverse proxy)                                                                                             |
| `DATABASE_PATH`  | `./data/crm.sqlite`                            | Fichier de base de données                                                                                                                                        |
| `APP_URL`        | `http://localhost:3000`                        | Adresse publique, pour les liens de réinitialisation                                                                                                              |
| `SIGNUP_ENABLED` | `true`                                         | `false` pour fermer les inscriptions (le 1er compte reste permis)                                                                                                 |
| `MAX_FICHES`     | `50000`                                        | Nombre maximal de fiches d'un même type par espace                                                                                                                |
| `COOKIE_SECURE`  | auto                                           | Forcer le cookie `Secure` (`true`/`false`)                                                                                                                        |
| `TZ`             | fuseau de la machine (Docker : `Europe/Paris`) | Fuseau qui fixe « aujourd'hui » et « en retard » côté serveur                                                                                                     |
| `TRUST_PROXY`    | `false`                                        | `true` derrière un reverse proxy (Caddy, Nginx), et seulement là : sans lui, tous les visiteurs partagent l'adresse du proxy et donc la même limite de tentatives |
| `CRM_BIND`       | `127.0.0.1`                                    | Docker : adresse du serveur sur laquelle le port est publié                                                                                                       |
| `CRM_PORT`       | `3000`                                         | Docker : port publié sur le serveur                                                                                                                               |
| `DOMAIN`         | –                                              | Domaine pour HTTPS automatique (Docker, profil `https`)                                                                                                           |

</details>

### Administration

Un petit outil en ligne de commande gère les comptes :

```sh
npm run admin -- users                       # lister les comptes
npm run admin -- create-user a@b.fr motdepasse
npm run admin -- reset-link a@b.fr           # lien de réinitialisation du mot de passe (1 h)
npm run admin -- delete-user a@b.fr
npm run admin -- spaces                      # espaces et membres
```

Avec Docker : `docker compose exec -u node crm node scripts/admin.mjs reset-link a@b.fr`.

L'application n'envoie pas d'e-mails : en cas de mot de passe oublié, l'administrateur génère un lien
avec `reset-link` et le transmet à l'utilisateur. Une fois connecté, chacun peut changer son mot de
passe depuis « Mon profil ».

### Sauvegarde et restauration

Tout est dans le dossier `data/`. Pour une sauvegarde à chaud cohérente :

```sh
sqlite3 data/crm.sqlite ".backup 'sauvegarde-$(date +%F).sqlite'"
```

ou arrêtez l'application et copiez le dossier `data/`. Pour restaurer, remettez le fichier en place
et redémarrez.

Chaque utilisateur peut aussi exporter ses données en JSON depuis « Mon profil » et les réimporter
ailleurs : sur la nouvelle installation, créez votre compte puis « Mon profil » → **Importer**.
Contacts, projets, rendez-vous, tâches et opérations sont recopiés, liens compris.

## 👥 Travailler en équipe

Chaque compte a un **espace personnel**, privé. Pour travailler à plusieurs, créez un **espace
d'équipe** depuis le sélecteur d'espace (en haut de la barre latérale) : contacts, projets, agenda
et tâches y sont communs. On passe d'un espace à l'autre sans se déconnecter.

| Rôle         | Peut…                                                                        |
| ------------ | ---------------------------------------------------------------------------- |
| Propriétaire | tout, y compris gérer les membres et invitations, et voir les finances       |
| Membre       | consulter et modifier contacts, projets, agenda et tâches (pas les finances) |
| Lecteur      | consulter seulement                                                          |

- **Inviter** : page Équipe → « Créer un lien d'invitation » (rôle au choix). Le lien sert une
  fois, pendant 7 jours. Il permet de créer son compte **même si `SIGNUP_ENABLED=false`** : c'est
  la façon normale d'ajouter un collègue sur un serveur fermé.
- **Attribuer** : tâches et rendez-vous ont un responsable ; « Mes tâches » et le tableau de bord
  « Ce qui me concerne » partent de là.
- **Charge** : le plan de charge se lit par personne (capacité de chacun, travail qui lui est
  attribué) ou pour toute l'équipe, avec ce qui reste à répartir.
- **En direct** : les changements des collègues (et des agents IA) s'affichent sans recharger. Une
  fiche ouverte n'est jamais modifiée sous vos yeux : un bandeau prévient, et seuls les champs que
  vous avez changés sont enregistrés.

<details>
<summary><b>Historique, départs et invitations</b></summary>

- **Historique** : chaque fiche indique qui l'a créée et modifiée en dernier.
- **Départ** : un membre retiré perd l'accès ; ses tâches redeviennent non attribuées, ses jetons
  d'agent pour cet espace sont révoqués. Un espace garde toujours au moins un propriétaire. Le
  dernier membre ne peut pas « quitter » : il supprime l'espace, ce qui redemande son mot de passe.
- **Invitation** : un lien utilisé par quelqu'un qui est déjà membre ne change pas son rôle et
  reste valable pour son destinataire.

</details>

Tout est contrôlé côté serveur : l'interface masque ce qui n'est pas permis, mais une requête
forgée ou un agent IA reçoit le même refus.

## 🤖 Agents IA (MCP)

OCRM embarque un serveur [MCP](https://modelcontextprotocol.io) : un agent IA (Claude Code, Claude
Desktop, ou tout client compatible) peut lire et gérer vos données à votre place, par exemple
« ajoute ce prospect », « qu'est-ce qui est en retard ? » ou « planifie un point avec Hélène jeudi ».

- **Adresse** : `https://<votre-domaine>/api/mcp` (en local : `http://localhost:3000/api/mcp`)
- **Transport** : Streamable HTTP
- **Authentification** : jeton d'accès personnel, en-tête `Authorization: Bearer ocrm_…`

**Créer un jeton** : « Mon profil » → **Agents IA (MCP)** → donnez un nom, choisissez l'accès
(_lecture et écriture_ ou _lecture seule_) → **Créer un jeton**. La valeur n'est affichée qu'une
fois ; l'écran fournit aussi la commande et la configuration prêtes à copier. Un jeton agit dans
**un** espace (celui qui est actif quand vous le créez), avec les droits actuels de votre rôle : si
vous êtes rétrogradé en lecteur ou retiré de l'équipe, votre agent l'est aussi. Il se révoque au
même endroit, avec effet immédiat.

**Connecter Claude Code** :

```sh
claude mcp add --transport http ocrm https://<votre-domaine>/api/mcp --header "Authorization: Bearer ocrm_…"
```

<details>
<summary><b>Autres clients</b></summary>

Fichier de configuration (`.mcp.json` de Claude Code et clients au même format) :

```json
{
  "mcpServers": {
    "ocrm": {
      "type": "http",
      "url": "https://<votre-domaine>/api/mcp",
      "headers": { "Authorization": "Bearer ocrm_…" }
    }
  }
}
```

Client qui ne sait lancer que des serveurs locaux (Claude Desktop, par exemple) : passez par le pont
`mcp-remote`, avec `"command": "npx"` et
`"args": ["mcp-remote", "https://<votre-domaine>/api/mcp", "--header", "Authorization: Bearer ocrm_…"]`.

Les connecteurs personnalisés de claude.ai (site web) exigent OAuth, qu'OCRM ne propose pas : utilisez
un des clients ci-dessus.

</details>

<details>
<summary><b>Outils exposés</b></summary>

| Outil                                                                              | Rôle                                                                                                  |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `get_overview`                                                                     | Vue d'ensemble : date du jour, retards, rendez-vous des 7 jours, projets en cours, trésorerie du mois |
| `list_contacts`, `list_projects`, `list_events`, `list_tasks`, `list_transactions` | Lecture, avec recherche texte, filtres (statut, catégorie, contact, projet…), dates et limite         |
| `list_members`                                                                     | Membres de l'espace (pour attribuer une tâche ou un rendez-vous)                                      |
| `create_*`, `update_*`, `delete_*`                                                 | Création, modification et suppression pour chacune des cinq tables                                    |

Soit 22 outils pour un propriétaire avec un jeton « lecture et écriture » ; les outils financiers
disparaissent pour un membre, et ceux qui écrivent pour un lecteur ou un jeton en lecture seule. Ils
sont générés depuis la définition des tables (`src/server/tables.ts`) et appliquent les mêmes
validations que l'interface.

</details>

> [!WARNING]
> Un jeton donne accès aux données de **son** compte uniquement ; seule son empreinte est stockée.
> Préférez un jeton en lecture seule quand l'agent n'a pas à modifier, n'utilisez MCP qu'en
> **HTTPS** sur un serveur public, et ne mettez jamais un jeton dans un dépôt git. Changer ou
> réinitialiser son mot de passe révoque **tous** ses jetons. Les suppressions faites par un agent
> sont définitives, comme dans l'interface : sauvegardez.

## 🔐 Sécurité

- Mots de passe hachés avec scrypt, session dans un cookie `HttpOnly` / `SameSite=Lax` dont seule
  l'empreinte est stockée, mot de passe redemandé pour supprimer le compte ou un espace.
- Écritures limitées à la même origine, taille des requêtes bornée, validation stricte de chaque
  champ, cloisonnement strict des données par espace.
- Politique de contenu (CSP) où seuls les scripts du serveur s'exécutent, HSTS dès que la requête
  arrive en HTTPS, conteneur Docker qui tourne sans les droits root.

<details>
<summary><b>Détails : tentatives de connexion, bornes, en-têtes</b></summary>

- **Tentatives de connexion** : seuls les échecs comptent, sur 15 minutes : 10 par compte et par
  adresse, 50 par adresse, 100 par compte toutes adresses confondues. Se tromper ne bloque que
  soi : un tiers ne peut pas verrouiller le compte d'un autre depuis une autre adresse.
- **Bornes** : 50 000 fiches de chaque type par espace (`MAX_FICHES`), 50 espaces d'équipe par
  propriétaire, 100 invitations en attente par espace, 20 appels par lot MCP.
- **En-têtes HTTP** (`src/lib/securite.ts`) : politique de contenu avec un « nonce » par requête,
  interdiction d'encadrer l'application dans un autre site, `nosniff`, `Referrer-Policy`. Si vous
  chargez une ressource depuis un autre domaine (police, image, script), ajoutez-le à la politique
  dans ce fichier, sinon le navigateur la bloquera.

</details>

Pour signaler une faille, suivez [SECURITY.md](SECURITY.md) plutôt que d'ouvrir un ticket.

## 🧑‍💻 Développement

```sh
npm run dev         # serveur de développement (rechargement à chaud)
npm run lint        # règles de code et mise en forme (npm run format pour corriger)
npm run typecheck   # vérification TypeScript
npm run build       # build de production dans .output/
npm test            # tests de bout en bout de l'API (après un build)
npm start           # lance le build
```

Construit avec [TanStack Start](https://tanstack.com/start) (React 19), Vite, Tailwind CSS,
React Query et `node:sqlite`.

<details>
<summary><b>Architecture</b></summary>

- `src/routes/` : pages (routage par fichiers TanStack Start)
- `src/routes/api/$.ts` : point de montage de l'API `/api/*`
- `src/server/` : code serveur uniquement, base SQLite et migrations (`db.ts`), comptes et
  sessions (`auth.ts`), accès aux tables (`tables.ts`), routes de l'API (`api.ts`)
- `src/server/mcp.ts` : serveur MCP pour agents IA (`/api/mcp`), outils générés depuis `tables.ts`
- `src/lib/data.ts` : accès aux données côté navigateur (React Query)
- `src/lib/session.ts` : état de session partagé par le front
- `scripts/admin.mjs` : outil d'administration
- `tests/api.test.mjs` : tests de l'API contre le serveur de production
- `tests/regles.test.mjs` : règles de calcul partagées (calendrier, recherche, saisie)

**Mises à jour en direct** (`src/server/bus.ts`, `flux.ts`, `src/lib/direct.ts`) : le serveur
signale aux navigateurs connectés ce qui a changé (« les tâches »), jamais le contenu ; chacun
relit avec ses droits. Connexion SSE sur `/api/flux`, sans réglage avec Caddy ni Nginx. Si un
proxy la bloque, l'application relit d'elle-même toutes les 20 secondes.

</details>

Les contributions sont les bienvenues : voir [CONTRIBUTING.md](CONTRIBUTING.md).

## ⚖️ Textes légaux

Les pages mentions légales, confidentialité, CGU et sous-traitance sont alimentées par
`src/lib/legal.ts` : renseignez-y l'éditeur et l'hébergeur de votre installation avant toute
ouverture au public. Tant que des champs restent `[à compléter]`, ces pages l'affichent en tête.
Avec l'image Docker, ce fichier est figé à la construction : modifiez-le, puis reconstruisez l'image
(`docker compose up -d --build`).

## 🧪 OCRM est en bêta

- **Sauvegardez** le dossier `data/` avant chaque mise à jour (voir
  [Sauvegarde et restauration](#sauvegarde-et-restauration)) : les mises à jour conservent vos
  données, mais une bêta n'offre pas encore toutes les garanties d'une version stable.
- **Les écrans, les options et les outils MCP peuvent encore changer** d'une version à l'autre.
- **Signalez ce qui ne va pas** dans les [tickets](https://github.com/cmhl-dev/ocrm/issues) :
  c'est ce qui fera sortir la version 1.0.

## 📄 Licence

OCRM est distribué sous licence [MIT](LICENSE) : vous pouvez l'utiliser, le modifier et le
redistribuer librement, y compris à des fins commerciales, en conservant la mention de licence.
