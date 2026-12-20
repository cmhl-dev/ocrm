# Politique de sécurité

## Signaler une faille

Merci de ne pas ouvrir de ticket public. Utilisez le signalement privé de GitHub : onglet
**Security** du dépôt, puis **Report a vulnerability**. Indiquez la version concernée, les étapes
pour reproduire et l'effet constaté.

## Versions suivies

Seule la dernière version publiée sur la branche `main` reçoit des correctifs.

## Avant d'exposer un serveur sur Internet

- Passez par HTTPS : `docker compose --profile https up -d --build`, ou votre propre reverse proxy.
- Réglez `TRUST_PROXY=true` derrière un proxy, et **seulement** dans ce cas.
- Ne publiez pas le port de l'application : gardez `CRM_BIND=127.0.0.1` (Docker) ou
  `HOST=127.0.0.1` (sans Docker).
- Créez vos comptes, puis passez `SIGNUP_ENABLED=false`.
- Sauvegardez régulièrement le dossier `data/`.

Les protections en place sont décrites dans la section « Sécurité » du [README](README.md#-sécurité).
