/**
 * Aides sur les étiquettes.
 *
 * Les étiquettes n'ont pas de table dédiée : elles vivent dans le tableau
 * `tags` de chaque contact. Toute la cohérence du vocabulaire repose donc sur
 * ces deux fonctions — comparer sans tenir compte de la casse, et normaliser
 * avant enregistrement.
 */

/** Deux étiquettes désignent-elles la même chose ? Insensible à la casse. */
export const sameTag = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("fr") === b.trim().toLocaleLowerCase("fr");

/** Nettoie une saisie : espaces réduits, longueur bornée. */
export const normalizeTag = (raw: string) => raw.trim().replace(/\s+/g, " ").slice(0, 40);

/** Vocabulaire déjà employé, sans doublon de casse, trié pour l'affichage. */
export function collectTags(rows: { tags: string[] | null }[]): string[] {
  const seen = new Map<string, string>();
  for (const r of rows) {
    for (const t of r.tags ?? []) {
      const k = t.toLocaleLowerCase("fr");
      if (!seen.has(k)) seen.set(k, t);
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, "fr"));
}
