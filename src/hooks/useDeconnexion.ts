import { useCallback } from "react";
import { useNavigate } from "@tanstack/react-router";

import { useAuth } from "@/hooks/useAuth";
import { isDemo, quitterDemo } from "@/lib/demo";
import { notifyError, notifySuccess } from "@/lib/notify";

/**
 * Déconnexion complète, la même partout (menu latéral, barre mobile, profil) :
 * ferme la session, vide le cache et ramène à la page de connexion. En
 * démonstration, quitte simplement la démo.
 */
export function useDeconnexion() {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  return useCallback(async () => {
    if (isDemo()) {
      quitterDemo();
      return;
    }
    try {
      await signOut();
    } catch (err) {
      notifyError("Déconnexion impossible : votre session est toujours ouverte", {
        description: (err as Error).message,
      });
      return;
    }
    notifySuccess("À bientôt !");
    await navigate({ to: "/connexion", replace: true });
  }, [signOut, navigate]);
}
