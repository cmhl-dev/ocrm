import { useState } from "react";

type Fiche = { id: string; updated_at: string; updated_by?: string | null };

/** Ce qui est arrivé à la fiche depuis l'ouverture du dialogue. */
export type Entretemps =
  { quoi: "modifiee"; par: string | null; recharger: () => void } | { quoi: "supprimee" } | null;

/**
 * Fiche telle qu'elle était à l'ouverture d'un dialogue.
 *
 * Les listes se mettent à jour en direct : sans ce gel, la modification d'un
 * collègue réinitialiserait le formulaire et effacerait la saisie en cours.
 * `liste` sert à signaler ce qui a changé entre-temps.
 */
export function useFicheOuverte<T extends Fiche>(
  open: boolean,
  fiche: T | null | undefined,
  liste: T[] | undefined,
): { fiche: T | null; entretemps: Entretemps } {
  const cle = open ? (fiche?.id ?? "nouvelle") : "";
  const [gel, setGel] = useState<{ cle: string; fiche: T | null }>({ cle: "", fiche: null });
  let courant = gel;
  if (gel.cle !== cle) {
    // Fermé, on garde la fiche : le titre ne doit pas changer pendant l'animation.
    courant = { cle, fiche: open ? (fiche ?? null) : gel.fiche };
    setGel(courant);
  }

  const ouverte = courant.fiche;
  if (!open || !ouverte || !liste) return { fiche: ouverte, entretemps: null };
  const actuelle = liste.find((f) => f.id === ouverte.id);
  if (!actuelle) return { fiche: ouverte, entretemps: { quoi: "supprimee" } };
  if (actuelle.updated_at <= ouverte.updated_at) return { fiche: ouverte, entretemps: null };
  return {
    fiche: ouverte,
    entretemps: {
      quoi: "modifiee",
      par: actuelle.updated_by ?? null,
      recharger: () => setGel({ cle, fiche: actuelle }),
    },
  };
}

/**
 * Ne garde que les champs réellement changés depuis l'ouverture.
 *
 * Envoyer tout le formulaire remettait aussi les anciennes valeurs des champs
 * qu'on n'a pas touchés, et annulait en silence ce qu'un collègue venait d'y
 * écrire. Vide et absent se valent : "" et null ne font pas une modification.
 */
export function champsModifies<V extends Record<string, unknown>>(
  valeurs: V,
  fiche: object,
): Partial<V> {
  const avant = fiche as Record<string, unknown>;
  const norme = (v: unknown) => JSON.stringify(v === "" || v === undefined ? null : v);
  return Object.fromEntries(
    Object.entries(valeurs).filter(([champ, v]) => norme(v) !== norme(avant[champ])),
  ) as Partial<V>;
}
