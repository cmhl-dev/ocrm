/**
 * Annonces de changements, entre les écritures et les navigateurs connectés.
 *
 * Une annonce ne porte que ce qui a changé (« tasks », « membres »…), jamais
 * de données : chaque navigateur relit ensuite avec ses propres droits.
 *
 * Tout est en mémoire : l'application est un seul processus, propriétaire de
 * sa base SQLite. Les annonces sont groupées sur un court instant — un import
 * de mille fiches n'en produit qu'une — ce qui les fait aussi partir après la
 * fin de la transaction en cours.
 */
export type Sujet =
  "contacts" | "projects" | "events" | "tasks" | "transactions" | "membres" | "invitations";

/** Pour chaque sujet, les onglets à l'origine du changement (null : inconnu, agent IA…). */
export type Lot = Map<Sujet, Set<string | null>>;

const DELAI_MS = 30;

type Etat = {
  abonnes: Map<string, Set<(lot: Lot) => void>>;
  lots: Map<string, Lot>;
  minuterie: ReturnType<typeof setTimeout> | null;
};

// Sur l'objet global : en développement, recharger un module ne doit pas
// séparer les abonnés de ceux qui publient.
const global_ = globalThis as { __ocrmBus?: Etat };
const etat = (global_.__ocrmBus ??= { abonnes: new Map(), lots: new Map(), minuterie: null });

function distribuer() {
  etat.minuterie = null;
  const lots = [...etat.lots];
  etat.lots.clear();
  for (const [espace, lot] of lots) {
    for (const recevoir of [...(etat.abonnes.get(espace) ?? [])]) recevoir(lot);
  }
}

export function publier(espace: string, sujet: Sujet, onglet?: string | undefined) {
  if (!etat.abonnes.has(espace)) return;
  const lot = etat.lots.get(espace) ?? new Map<Sujet, Set<string | null>>();
  lot.set(sujet, (lot.get(sujet) ?? new Set()).add(onglet ?? null));
  etat.lots.set(espace, lot);
  etat.minuterie ??= setTimeout(distribuer, DELAI_MS);
}

/** S'abonne aux changements d'un espace ; renvoie de quoi se désabonner. */
export function abonner(espace: string, recevoir: (lot: Lot) => void): () => void {
  const groupe = etat.abonnes.get(espace) ?? new Set();
  groupe.add(recevoir);
  etat.abonnes.set(espace, groupe);
  return () => {
    groupe.delete(recevoir);
    if (groupe.size === 0 && etat.abonnes.get(espace) === groupe) etat.abonnes.delete(espace);
  };
}
