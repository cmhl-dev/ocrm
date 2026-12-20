/**
 * En-têtes de sécurité HTTP, posés sur toutes les réponses du serveur.
 *
 * - `Content-Security-Policy` : les scripts ne s'exécutent que s'ils viennent
 *   du serveur ou portent le « nonce » de la requête ; l'application ne peut
 *   pas être encadrée par un autre site (`frame-ancestors`), ni envoyer de
 *   données ailleurs que chez elle (`connect-src`, `form-action`).
 * - `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`,
 *   `Permissions-Policy`, `Cross-Origin-Opener-Policy` : protections classiques.
 * - `Strict-Transport-Security` : seulement quand la requête est arrivée en HTTPS.
 *
 * Ce fichier ne dépend de rien : il est appelé par `src/start.ts` (chaque
 * requête) et par `src/server.ts` (pages d'erreur de dernier recours).
 */

/** Polices Google chargées par la page racine (`src/routes/__root.tsx`). */
const FEUILLES_EXTERNES = "https://fonts.googleapis.com";
const POLICES_EXTERNES = "https://fonts.gstatic.com";

/** Valeur aléatoire, propre à chaque requête, qui autorise les scripts en ligne du serveur. */
export function genererNonce(): string {
  const octets = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...octets));
}

/** Politique des pages de l'application. */
export function cspDesPages(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    // Les attributs `style` posés par React et les bibliothèques d'interface
    // imposent 'unsafe-inline' pour les styles ; les scripts, eux, restent stricts.
    `style-src 'self' 'unsafe-inline' ${FEUILLES_EXTERNES}`,
    `font-src 'self' ${POLICES_EXTERNES}`,
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/**
 * Politique des réponses qui ne sont pas des pages (JSON de l'API) et des pages
 * d'erreur de dernier recours : rien ne s'y exécute, seul leur style en ligne passe.
 */
export const CSP_MINIMALE =
  "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

function estHttps(request: Request): boolean {
  const force = typeof process !== "undefined" ? process.env["COOKIE_SECURE"] : undefined;
  if (force === "true") return true;
  if (force === "false") return false;
  const proto = request.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0]!.trim() === "https";
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

/** En-têtes communs à toutes les réponses. */
function enTetesCommuns(request: Request): Record<string, string> {
  return {
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    // L'adresse complète (qui peut porter un jeton de réinitialisation ou
    // d'invitation) n'est jamais transmise à un autre site.
    "referrer-policy": "strict-origin-when-cross-origin",
    "cross-origin-opener-policy": "same-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    ...(estHttps(request) ? { "strict-transport-security": "max-age=15552000" } : {}),
  };
}

/**
 * Pose les en-têtes de sécurité sur `response`. `csp` vaut la politique à
 * appliquer, ou `null` pour ne pas en poser (serveur de développement, dont le
 * rechargement à chaud a besoin de scripts que la politique refuserait).
 *
 * Les en-têtes d'une réponse sont parfois figés (redirection, réponse
 * relayée) : on en reconstruit alors une copie.
 */
export function securiser(response: Response, request: Request, csp: string | null): Response {
  const aPoser = {
    ...enTetesCommuns(request),
    ...(csp ? { "content-security-policy": csp } : {}),
  };
  try {
    for (const [nom, valeur] of Object.entries(aPoser)) response.headers.set(nom, valeur);
    return response;
  } catch {
    const headers = new Headers(response.headers);
    for (const [nom, valeur] of Object.entries(aPoser)) headers.set(nom, valeur);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
}

/** La réponse est-elle un document HTML ? */
export const estHtml = (response: Response) =>
  (response.headers.get("content-type") ?? "").includes("text/html");
