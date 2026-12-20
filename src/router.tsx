import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { getGlobalStartContext } from "@tanstack/react-start";
import { ApiError } from "./lib/api";
import { routeTree } from "./routeTree.gen";

/**
 * Nonce de la requête en cours, tiré par `securiteMiddleware` (`start.ts`).
 * Côté navigateur il n'y a rien à lire ici : le routeur le retrouve seul dans
 * la balise `<meta property="csp-nonce">` posée par la page racine.
 */
function nonceDeLaRequete(): string | undefined {
  try {
    const contexte = getGlobalStartContext() as { nonce?: unknown } | undefined;
    return typeof contexte?.nonce === "string" ? contexte.nonce : undefined;
  } catch {
    return undefined;
  }
}

/** Une erreur 4xx est une réponse du serveur : la redemander ne la changera pas. */
const reessayer = (tentatives: number, erreur: unknown) => {
  const statut = erreur instanceof ApiError ? erreur.status : 0;
  return (statut === 0 || statut >= 500) && tentatives < 2;
};

export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // Passer d'une page à l'autre ne recharge pas tout : les données de
        // moins de 30 s sont réutilisées. Chaque écriture rafraîchit de toute
        // façon les listes qu'elle touche (voir `lib/data.ts`).
        staleTime: 30_000,
        retry: reessayer,
        // L'application est souvent hébergée sur la machine elle-même : elle
        // doit fonctionner sans accès à Internet. Par défaut, React Query
        // suspend tout dès que le navigateur se dit hors ligne.
        networkMode: "always",
      },
      mutations: { networkMode: "always" },
    },
  });
  const nonce = nonceDeLaRequete();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    // Posé sur chaque script en ligne émis au rendu serveur.
    ...(nonce ? { ssr: { nonce } } : {}),
  });

  return router;
};
