import { createFileRoute } from "@tanstack/react-router";

/**
 * Point de montage de l'API : tout `/api/*` est délégué à `src/server/api.ts`.
 * L'import est dynamique pour que le code serveur (SQLite, mots de passe) ne
 * soit jamais embarqué dans le bundle du navigateur.
 */
const handle = async ({ request }: { request: Request }) => {
  const { handleApi } = await import("@/server/api");
  return handleApi(request);
};

export const Route = createFileRoute("/api/$")({
  server: {
    handlers: {
      GET: handle,
      POST: handle,
      PATCH: handle,
      PUT: handle,
      DELETE: handle,
    },
  },
});
