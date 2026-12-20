# ── Build ────────────────────────────────────────────────────────────────────
FROM node:22-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

# ── Exécution ────────────────────────────────────────────────────────────────
# `.output/` est autonome (dépendances incluses) : pas de npm install ici.
FROM node:22-slim
WORKDIR /app

# NODE_OPTIONS : `node:sqlite` est encore marqué expérimental ; sans ce réglage,
# chaque commande d'administration (`docker compose exec … admin.mjs`) afficherait
# l'avertissement avant sa réponse.
ENV NODE_ENV=production \
    NODE_OPTIONS=--disable-warning=ExperimentalWarning \
    HOST=0.0.0.0 \
    PORT=3000 \
    DATABASE_PATH=/app/data/crm.sqlite

COPY --from=build /app/.output ./.output
COPY scripts ./scripts

# Le conteneur démarre en root le temps de rendre /app/data à l'utilisateur
# « node », sous lequel l'application s'exécute (voir scripts/entree-docker.sh).
RUN mkdir -p /app/data && chown node:node /app/data

VOLUME ["/app/data"]
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["sh", "/app/scripts/entree-docker.sh"]
CMD ["node", "--disable-warning=ExperimentalWarning", ".output/server/index.mjs"]
