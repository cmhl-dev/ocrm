import { useQueryClient } from "@tanstack/react-query";
import { CloudOff, RotateCw } from "lucide-react";
import { useCallback, useState, useSyncExternalStore, type ReactNode } from "react";

import { Button } from "@/components/ui/button";

/** Données sans lesquelles une page afficherait « vide » à tort. */
const ESSENTIELLES = new Set([
  "espaces",
  "profile",
  "contacts",
  "events",
  "tasks",
  "projects",
  "transactions",
]);

/**
 * Remplace la page quand ses données n'ont pas pu être chargées.
 *
 * Sans cela, un serveur arrêté affichait « votre espace est encore vide » :
 * de quoi croire à une perte de données. Si une version plus ancienne est
 * encore en mémoire, on continue à l'afficher.
 */
export function GardePanne({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [relance, setRelance] = useState(false);

  const enPanne = useCallback(
    () =>
      qc
        .getQueryCache()
        .getAll()
        .filter(
          (q) =>
            ESSENTIELLES.has(String(q.queryKey[0])) &&
            q.state.status === "error" &&
            q.state.data === undefined,
        ),
    [qc],
  );
  const message = useSyncExternalStore(
    useCallback((f: () => void) => qc.getQueryCache().subscribe(f), [qc]),
    () => {
      const erreur = enPanne()[0]?.state.error;
      return erreur ? erreur.message || "Erreur inconnue." : null;
    },
    () => null,
  );

  if (message === null) return children;
  return (
    <section role="alert" className="card-soft mx-auto mt-10 max-w-lg p-8 text-center">
      <CloudOff className="mx-auto size-8 text-muted-foreground" />
      <h1 className="mt-4 text-lg font-semibold">Vos données n'ont pas pu être chargées</h1>
      <p className="mt-2 text-sm text-muted-foreground">{message} Rien n'a été perdu.</p>
      <Button
        className="mt-6"
        disabled={relance}
        onClick={async () => {
          setRelance(true);
          await Promise.allSettled(enPanne().map((q) => q.fetch()));
          setRelance(false);
        }}
      >
        <RotateCw className={`size-4 ${relance ? "animate-spin" : ""}`} /> Réessayer
      </Button>
    </section>
  );
}
