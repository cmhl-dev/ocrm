/**
 * État de session, partagé par tout le front.
 *
 * Une seule source de vérité : la garde des routes protégées
 * (`_authenticated`), le fournisseur React (`useAuth`) et les pages de
 * connexion lisent et mettent à jour ce même état. Sans cela, une session
 * expirée côté serveur laissait l'interface croire l'utilisateur encore
 * connecté, et la page de connexion et le tableau de bord se renvoyaient la
 * balle sans fin.
 */
import { api, type SessionInfo, type SessionUser } from "./api";

export type SessionState = {
  user: SessionUser | null;
  signupEnabled: boolean;
  loading: boolean;
};

/** Instantané utilisé au rendu serveur et avant le premier appel. */
const INITIAL: SessionState = { user: null, signupEnabled: true, loading: true };

let state: SessionState = INITIAL;
const listeners = new Set<() => void>();

function set(next: SessionState) {
  state = next;
  for (const listener of listeners) listener();
}

export const sessionStore = {
  get: () => state,
  getServer: () => INITIAL,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

/** Dernière réponse du serveur sur la session, en millisecondes. */
let verifieeLe = 0;

/**
 * Interroge le serveur et met l'état à jour. Ne lève jamais d'erreur.
 *
 * Un serveur momentanément injoignable ne vaut pas déconnexion : si un
 * utilisateur était connu, on le garde. Seule une réponse du serveur l'efface.
 */
export async function loadSession(): Promise<SessionUser | null> {
  try {
    const info = await api<SessionInfo>("/auth/session");
    verifieeLe = Date.now();
    set({ user: info.user, signupEnabled: info.signupEnabled, loading: false });
    return info.user;
  } catch {
    set({ ...state, loading: false });
    return state.user;
  }
}

/** Au-delà, la session est revérifiée, sans faire attendre la navigation. */
const FRAICHEUR = 60_000;

/**
 * Utilisateur connecté, pour la garde des pages. La première fois, on attend
 * le serveur ; ensuite la page s'ouvre tout de suite et la vérification se
 * fait en arrière-plan. Le serveur contrôle de toute façon chaque requête.
 */
export async function sessionPourNavigation(): Promise<SessionUser | null> {
  const connu = state.user;
  if (!connu) return loadSession();
  if (Date.now() - verifieeLe > FRAICHEUR) {
    void loadSession().then((user) => {
      // Session fermée, ou autre compte ouvert dans un autre onglet : on
      // repart d'une page neuve plutôt que de mélanger deux comptes.
      if (state.user === user && user?.id !== connu.id) window.location.reload();
    });
  }
  return connu;
}

/** Oublie l'utilisateur côté interface (déconnexion, session expirée). */
export function clearSession() {
  set({ ...state, user: null, loading: false });
}
