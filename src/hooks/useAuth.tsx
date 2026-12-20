import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { useQueryClient } from "@tanstack/react-query";

import { api, ApiError, type SessionUser } from "@/lib/api";
import { stopDemo } from "@/lib/demo";
import { memoriserEspace } from "@/lib/espace-stockage";
import { clearSession, loadSession, sessionStore } from "@/lib/session";

type AuthValue = {
  /** Présente quand un utilisateur est connecté (compatibilité avec l'ancienne API). */
  session: { user: SessionUser } | null;
  user: SessionUser | null;
  loading: boolean;
  /** Les inscriptions sont-elles ouvertes sur ce serveur ? */
  signupEnabled: boolean;
  refresh: () => Promise<SessionUser | null>;
  /**
   * À appeler juste après une connexion ou une inscription réussie : sort de
   * la démonstration, oublie tout ce que le compte précédent avait chargé,
   * puis relit la session.
   */
  entrer: () => Promise<SessionUser | null>;
  /**
   * Ferme la session. Lève une erreur si le serveur n'a pas pu la fermer : on
   * ne dit pas « déconnecté » à quelqu'un dont la session reste ouverte.
   * `local` : le serveur l'a déjà fermée, il ne reste qu'à l'oublier ici.
   */
  signOut: (options?: { local?: boolean }) => Promise<void>;
};

const AuthContext = createContext<AuthValue>({
  session: null,
  user: null,
  loading: true,
  signupEnabled: true,
  refresh: async () => null,
  entrer: async () => null,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  // L'état vit dans `lib/session` : la garde des routes le met à jour elle
  // aussi, si bien que l'interface ne garde jamais un utilisateur périmé.
  const { user, signupEnabled, loading } = useSyncExternalStore(
    sessionStore.subscribe,
    sessionStore.get,
    sessionStore.getServer,
  );

  useEffect(() => {
    void loadSession();
  }, []);

  const qc = useQueryClient();

  /** Rien de ce qu'un compte a chargé ne doit rester visible du suivant. */
  const viderCache = useCallback(async () => {
    await qc.cancelQueries();
    qc.clear();
  }, [qc]);

  const signOut = useCallback(
    async (options: { local?: boolean } = {}) => {
      if (!options.local) {
        try {
          await api("/auth/logout", { method: "POST", body: {} });
        } catch (e) {
          if (!(e instanceof ApiError) || e.status === 0 || e.status >= 500) throw e;
        }
      }
      // Le prochain compte connecté dans ce navigateur repart de son espace personnel.
      memoriserEspace(null);
      clearSession();
      await viderCache();
    },
    [viderCache],
  );

  const entrer = useCallback(async () => {
    // Un passage par la démonstration laisse un drapeau dans l'onglet : sans
    // ce nettoyage, le compte réel s'ouvrirait sur les données fictives.
    stopDemo();
    await viderCache();
    return loadSession();
  }, [viderCache]);

  return (
    <AuthContext.Provider
      value={{
        session: user ? { user } : null,
        user,
        loading,
        signupEnabled,
        refresh: loadSession,
        entrer,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
