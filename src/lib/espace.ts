/**
 * Espace actif (personnel ou d'équipe) côté navigateur.
 *
 * Le choix vit par onglet (`sessionStorage`) : deux onglets peuvent travailler
 * dans deux espaces différents. Le dernier choix est aussi mémorisé
 * (`localStorage`) pour rouvrir l'application là où on l'a laissée.
 *
 * Il est envoyé au serveur à chaque appel (en-tête `X-OCRM-Espace`, voir
 * `api.ts`) ; c'est le serveur qui décide de ce qui est permis, ce module ne
 * fait que refléter ses réponses dans l'interface.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";

import { api } from "./api";
import { isDemo } from "./demo";
import { abonnerEspace as abonner, espaceDemande, memoriserEspace } from "./espace-stockage";

export { memoriserEspace } from "./espace-stockage";

export type Role = "proprietaire" | "membre" | "lecteur";

export type Espace = {
  id: string;
  name: string;
  kind: "personnel" | "equipe";
  role: Role;
  members: number;
};

export type Membre = {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  weekly_capacity_hours: number | null;
  role: Role;
  joined_at: string;
};

export const ROLES: { value: Role; label: string; description: string }[] = [
  {
    value: "proprietaire",
    label: "Propriétaire",
    description: "Gère l'espace et ses membres, voit les finances.",
  },
  { value: "membre", label: "Membre", description: "Consulte et modifie les données." },
  { value: "lecteur", label: "Lecteur", description: "Consulte seulement." },
];

export const roleLabel = (r: Role) => ROLES.find((x) => x.value === r)?.label ?? r;

/* ── Hooks ───────────────────────────────────────────────────────────────── */

export function useEspaces() {
  return useQuery({
    queryKey: ["espaces"],
    queryFn: () => api<Espace[]>("/espaces"),
    enabled: !isDemo(),
    staleTime: 30_000,
  });
}

const ESPACE_DEMO: Espace = {
  id: "demo",
  name: "Espace personnel",
  kind: "personnel",
  role: "proprietaire",
  members: 1,
};

/** L'espace actif et les moyens d'en changer. */
export function useEspaceActif() {
  const demande = useSyncExternalStore(abonner, espaceDemande, () => null);
  const { data: espaces = [], isLoading } = useEspaces();
  const qc = useQueryClient();
  const demo = isDemo();

  const actif = useMemo<Espace | null>(() => {
    if (demo) return ESPACE_DEMO;
    if (espaces.length === 0) return null;
    return (
      espaces.find((e) => e.id === demande) ??
      espaces.find((e) => e.kind === "personnel") ??
      espaces[0] ??
      null
    );
  }, [demo, espaces, demande]);

  // Espace mémorisé qui n'existe plus (quitté, supprimé) : on l'oublie.
  useEffect(() => {
    if (!demo && demande && espaces.length > 0 && !espaces.some((e) => e.id === demande)) {
      memoriserEspace(null);
    }
  }, [demo, demande, espaces]);

  const changer = useCallback(
    (id: string) => {
      memoriserEspace(id);
      // Rien de l'espace précédent ne doit rester affiché dans le nouveau.
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "espaces" });
      void qc.invalidateQueries();
    },
    [qc],
  );

  return { espaces: demo ? [ESPACE_DEMO] : espaces, actif, chargement: isLoading, changer };
}

/** Ce que l'utilisateur peut faire dans l'espace actif. */
export function useDroits() {
  const { actif } = useEspaceActif();
  // Tant que l'espace n'est pas connu, on ne suppose aucun droit sensible :
  // pas de finances (ni affichées, ni demandées au serveur), pas de gestion
  // d'équipe. On ne bloque pas non plus l'écriture, pour ne pas faire clignoter
  // le bandeau « lecture seule » à chaque chargement.
  const role: Role | null = actif?.role ?? null;
  return {
    role,
    espace: actif,
    pret: actif !== null,
    estEquipe: actif?.kind === "equipe",
    voitFinances: role === "proprietaire",
    peutModifier: role !== "lecteur",
    gereEquipe: role === "proprietaire" && actif?.kind === "equipe",
  };
}

/** Membres de l'espace actif (soi seul dans un espace personnel). */
export function useMembres() {
  const { actif } = useEspaceActif();
  const equipe = actif?.kind === "equipe";
  return useQuery({
    queryKey: ["membres", actif?.id],
    queryFn: () => api<Membre[]>(`/espaces/${actif!.id}/membres`),
    enabled: !!actif && equipe && !isDemo(),
    staleTime: 30_000,
  });
}

export const nomMembre = (m: Pick<Membre, "first_name" | "last_name" | "email"> | undefined) =>
  m ? `${m.first_name ?? ""} ${m.last_name ?? ""}`.trim() || m.email : "Ancien membre";

export const initialesMembre = (
  m: Pick<Membre, "first_name" | "last_name" | "email"> | undefined,
) => {
  if (!m) return "?";
  const nom = nomMembre(m);
  const mots = nom.split(/[\s@.]+/).filter(Boolean);
  return ((mots[0]?.[0] ?? "") + (mots[1]?.[0] ?? "")).toUpperCase() || "?";
};
