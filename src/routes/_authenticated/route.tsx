import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import type { SessionUser } from "@/lib/api";
import { sessionPourNavigation } from "@/lib/session";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/hooks/useAuth";
import { isDemo } from "@/lib/demo";

/**
 * Dès que la session est oubliée (déconnexion, compte supprimé), l'application
 * disparaît : encore affichée le temps de changer de page, elle relancerait
 * ses requêtes, que le serveur refuserait toutes.
 */
function EspaceConnecte() {
  const { user } = useAuth();
  if (!user && !isDemo()) return null;
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async (): Promise<{ user: SessionUser | null }> => {
    // Le mode démo ne touche jamais le serveur : ni session, ni requête.
    if (isDemo()) return { user: null };
    // L'état partagé est mis à jour au passage : si la session a expiré, la
    // page de connexion le sait et ne renvoie pas ici en boucle.
    const user = await sessionPourNavigation();
    if (!user) throw redirect({ to: "/connexion" });
    return { user };
  },
  component: EspaceConnecte,
});
