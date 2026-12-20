import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { LogoTile } from "@/components/brand";
import { startDemo } from "@/lib/demo";

/** Cible facultative : /demo?vers=/agenda ouvre la démo sur cette page. */
type DemoSearch = { vers?: string };

export const Route = createFileRoute("/demo")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): DemoSearch => {
    const vers = typeof search["vers"] === "string" ? search["vers"] : undefined;
    // Uniquement des chemins internes : une valeur libre ouvrirait une
    // redirection vers n'importe quel site depuis un lien partagé.
    return vers && /^\/[A-Za-z0-9\-/]*$/.test(vers) ? { vers } : {};
  },
  head: () => ({
    meta: [
      { title: "Démonstration — OCRM" },
      {
        name: "description",
        content:
          "Essayez OCRM avec un jeu de données fictives, sans créer de compte ni saisir de mot de passe.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DemoEntry,
});

function DemoEntry() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { vers } = Route.useSearch();

  useEffect(() => {
    startDemo();
    // Le cache peut contenir les données d'une vraie session : on repart à zéro.
    qc.clear();
    navigate({ to: vers ?? "/tableau-de-bord", replace: true });
  }, [navigate, qc, vers]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
      <LogoTile size="lg" />
      <p className="text-sm text-muted-foreground">Préparation de la démonstration…</p>
    </div>
  );
}
