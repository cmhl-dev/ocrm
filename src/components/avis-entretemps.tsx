import { RefreshCw, TriangleAlert } from "lucide-react";

import type { Entretemps } from "@/hooks/useFicheOuverte";
import { nomMembre, useMembres } from "@/lib/espace";
import { useAuth } from "@/hooks/useAuth";

/**
 * Prévient, dans un dialogue ouvert, que la fiche a changé entre-temps. Rien
 * n'est remplacé d'office : la saisie en cours reste à son auteur.
 */
/** Reste collé au bas du dialogue : un long formulaire le cacherait sinon. */
const CADRE =
  "sticky bottom-0 z-10 rounded-2xl border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg";

export function AvisEntretemps({ entretemps }: { entretemps: Entretemps }) {
  const { user } = useAuth();
  const { data: membres } = useMembres();
  if (!entretemps) return null;

  if (entretemps.quoi === "supprimee") {
    return (
      <p role="status" className={`${CADRE} flex items-start gap-2 border-destructive/40`}>
        <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-destructive" />
        Cette fiche vient d'être supprimée : vos changements ne pourront pas être enregistrés.
      </p>
    );
  }

  const auteur = membres?.find((m) => m.id === entretemps.par);
  const qui = auteur && auteur.id !== user?.id ? nomMembre(auteur) : "un autre appareil";
  return (
    <div
      role="status"
      className={`${CADRE} flex flex-wrap items-center gap-x-3 gap-y-1 border-warning/50`}
    >
      <span className="min-w-0 flex-1">
        Modifiée à l'instant par {qui}. Seuls les champs que vous changez seront enregistrés.
      </span>
      <button
        type="button"
        onClick={entretemps.recharger}
        className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
      >
        <RefreshCw className="size-3" /> Voir la nouvelle version
      </button>
    </div>
  );
}
