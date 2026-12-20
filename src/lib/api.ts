import { espaceDemande, memoriserEspace } from "./espace-stockage";

/**
 * Client de l'API du serveur (`/api/*`). La session voyage dans un cookie
 * HttpOnly : aucun jeton n'est manipulé côté navigateur.
 */

/**
 * Identifiant de cet onglet, le temps de la page. Le serveur le joint aux
 * annonces de changement pour que l'auteur ne relise pas deux fois ses listes.
 */
export const ONGLET = Math.random().toString(36).slice(2) + Date.now().toString(36);

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T = unknown>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const method = options.method ?? (options.body === undefined ? "GET" : "POST");
  const espace = espaceDemande();
  const envoi: RequestInit = {
    method,
    credentials: "same-origin",
    headers: {
      ...(options.body === undefined ? {} : { "content-type": "application/json" }),
      // Espace de travail visé (personnel ou d'équipe) : voir lib/espace.ts.
      ...(espace ? { "x-ocrm-espace": espace } : {}),
      "x-ocrm-onglet": ONGLET,
    },
    body: options.body === undefined ? null : JSON.stringify(options.body),
  };
  let res: Response;
  try {
    res = await fetch(`/api${path}`, envoi);
  } catch {
    // Le navigateur ne dit que « Failed to fetch » : on l'écrit en clair.
    throw new ApiError(0, "Serveur injoignable. Vérifiez votre connexion, puis réessayez.");
  }
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  // Session expirée ou fermée ailleurs : plutôt que de laisser chaque écran
  // afficher « Non connecté », on renvoie vers la page de connexion.
  if (
    res.status === 401 &&
    !path.startsWith("/auth/") &&
    typeof window !== "undefined" &&
    window.location.pathname !== "/connexion"
  ) {
    window.location.assign("/connexion");
  }
  // Espace mémorisé devenu inaccessible (quitté, supprimé, retiré) : on
  // l'oublie et on recharge sur l'espace personnel.
  if (
    res.status === 404 &&
    espace &&
    typeof window !== "undefined" &&
    data &&
    typeof data === "object" &&
    "error" in data &&
    data.error === "Espace introuvable."
  ) {
    memoriserEspace(null);
    window.location.reload();
  }
  if (!res.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : `Erreur ${res.status}`;
    throw new ApiError(res.status, message);
  }
  return data as T;
}

export type SessionUser = { id: string; email: string };
export type SessionInfo = { user: SessionUser | null; signupEnabled: boolean };
