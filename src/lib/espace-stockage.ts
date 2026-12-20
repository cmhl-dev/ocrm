/**
 * Mémorisation de l'espace actif (sans dépendance à React ni à l'API) :
 * partagée par `api.ts`, qui l'envoie au serveur, et `espace.ts`.
 */
/* ── Choix de l'espace ───────────────────────────────────────────────────── */

const CLE_ONGLET = "ocrm-espace";
const CLE_DERNIER = "ocrm:dernier-espace";
const abonnes = new Set<() => void>();

const lire = (stockage: () => Storage, cle: string) => {
  try {
    return stockage().getItem(cle);
  } catch {
    return null;
  }
};

/** Valeur d'onglet qui veut dire « espace personnel, choisi une fois pour toutes ». */
const PERSONNEL = "personnel";

/**
 * Identifiant de l'espace demandé par cet onglet (null : l'espace personnel).
 *
 * À la première lecture, l'onglet adopte le dernier espace utilisé **et s'y
 * tient**. Sans cela, changer d'espace dans un autre onglet changeait aussi la
 * cible de celui-ci, qui affichait un espace et enregistrait dans l'autre.
 */
export function espaceDemande(): string | null {
  if (typeof window === "undefined") return null;
  const onglet = lire(() => window.sessionStorage, CLE_ONGLET);
  if (onglet) return onglet === PERSONNEL ? null : onglet;
  const dernier = lire(() => window.localStorage, CLE_DERNIER);
  try {
    window.sessionStorage.setItem(CLE_ONGLET, dernier ?? PERSONNEL);
  } catch {
    /* stockage indisponible : rien à retenir */
  }
  return dernier;
}

export function memoriserEspace(id: string | null) {
  try {
    if (id) {
      window.sessionStorage.setItem(CLE_ONGLET, id);
      window.localStorage.setItem(CLE_DERNIER, id);
    } else {
      window.sessionStorage.removeItem(CLE_ONGLET);
      window.localStorage.removeItem(CLE_DERNIER);
    }
  } catch {
    /* stockage indisponible : on reste sur l'espace personnel */
  }
  for (const f of abonnes) f();
}

export const abonnerEspace = (f: () => void) => {
  abonnes.add(f);
  return () => {
    abonnes.delete(f);
  };
};
