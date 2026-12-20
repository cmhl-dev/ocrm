/**
 * Recherche de texte, la même partout (listes, palette de commandes).
 *
 * Insensible à la casse et aux accents : sans ça, « reunion » ne trouve pas
 * « Réunion », et dans une application française la recherche paraît cassée.
 * Tous les mots saisis doivent se retrouver dans la fiche, dans n'importe quel
 * ordre : « dupont devis » trouve « Envoyer le devis — Dupont ».
 */
export const aplatir = (v: string) =>
  v
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("fr");

/**
 * Un mot d'une ou deux lettres doit commencer un mot de la fiche : sinon
 * « carte a » retiendrait aussi « Carte B », le « a » se trouvant dans « carte ».
 */
const contient = (cible: string, mot: string) => {
  if (mot.length > 2) return cible.includes(mot);
  for (let i = cible.indexOf(mot); i !== -1; i = cible.indexOf(mot, i + 1)) {
    if (i === 0 || !/[\p{L}\p{N}]/u.test(cible[i - 1]!)) return true;
  }
  return false;
};

/** Prépare une requête une fois, puis teste chaque fiche par ses champs. */
export function chercheur(requete: string): (champs: (string | null | undefined)[]) => boolean {
  const mots = aplatir(requete).trim().split(/\s+/).filter(Boolean);
  if (mots.length === 0) return () => true;
  // « 06 12 34 » et « 061234 » désignent le même numéro.
  const chiffres = /^[\d\s.+()-]{4,}$/.test(requete.trim()) ? requete.replace(/\D/g, "") : "";
  return (champs) => {
    const cible = aplatir(champs.filter(Boolean).join(" "));
    if (mots.every((m) => contient(cible, m))) return true;
    return chiffres.length >= 4 && champs.some((c) => c && c.replace(/\D/g, "").includes(chiffres));
  };
}
