#!/bin/sh
# Point d'entrée de l'image Docker.
#
# Sous Linux, Docker crée le dossier ./data de l'hôte au nom de root quand il
# n'existe pas encore : l'application, qui tourne sous l'utilisateur « node »,
# ne pourrait pas y écrire sa base. On rend donc le dossier à « node », puis on
# abandonne les droits root avant de lancer quoi que ce soit.
#
# Conteneur lancé avec un autre utilisateur (`user:` dans docker-compose.yml) :
# rien n'est modifié, c'est à vous de donner les droits sur le dossier.
set -e

if [ "$(id -u)" = "0" ]; then
  dossier="$(dirname "${DATABASE_PATH:-/app/data/crm.sqlite}")"
  mkdir -p "$dossier"
  # Seulement ce qui n'appartient pas déjà à « node » : instantané ensuite.
  find "$dossier" ! -user node -exec chown node:node {} +
  exec setpriv --reuid=node --regid=node --init-groups -- "$@"
fi

exec "$@"
