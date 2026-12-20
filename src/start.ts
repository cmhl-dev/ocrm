import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { CSP_MINIMALE, cspDesPages, estHtml, genererNonce, securiser } from "./lib/securite";

/**
 * En-têtes de sécurité (voir `lib/securite.ts`). Premier de la chaîne : il voit
 * la réponse finale, y compris une page d'erreur produite plus bas.
 *
 * Le « nonce » est tiré ici, passé au routeur par le contexte (`router.tsx`
 * le lit, et le rendu le pose sur chaque script en ligne), puis annoncé dans la
 * politique de contenu : un script injecté par un tiers ne le connaît pas et
 * ne s'exécute pas.
 */
const securiteMiddleware = createMiddleware().server(async ({ next, request }) => {
  const nonce = genererNonce();
  const resultat = await next({ context: { nonce } });
  // En développement, le rechargement à chaud injecte des scripts que la
  // politique refuserait : elle n'est posée qu'en production.
  const csp = import.meta.env.DEV
    ? null
    : estHtml(resultat.response)
      ? cspDesPages(nonce)
      : CSP_MINIMALE;
  const securisee = securiser(resultat.response, request, csp);
  return securisee === resultat.response ? resultat : securisee;
});

const errorMiddleware = createMiddleware().server(async ({ next, request }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

export const startInstance = createStart(() => ({
  requestMiddleware: [securiteMiddleware, errorMiddleware, csrfMiddleware],
}));
