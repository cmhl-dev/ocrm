/**
 * Masquage du guide de démarrage.
 *
 * Conservé dans le navigateur et non en base : ce serait une colonne de plus
 * pour une préférence sans conséquence, et le guide disparaît de toute façon
 * tout seul une fois les étapes faites. Il reste rappelable depuis le profil,
 * pour qu'un masquage par mégarde ne soit pas définitif.
 *
 * Ces valeurs vivent hors du composant : les exporter depuis un fichier de
 * composants casserait le rafraîchissement à chaud de ce fichier.
 */
export const CLE_MASQUAGE = "ocrm:demarrage-masque";

export const masquerDemarrage = (masque: boolean) => {
  try {
    if (masque) window.localStorage.setItem(CLE_MASQUAGE, "1");
    else window.localStorage.removeItem(CLE_MASQUAGE);
  } catch {
    /* stockage bloqué : le guide réapparaîtra, sans conséquence */
  }
};

export const demarrageMasque = () => {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(CLE_MASQUAGE) === "1";
  } catch {
    return false;
  }
};

/**
 * La capacité hebdomadaire a-t-elle été réglée une fois ? Comparer à 35 h ne
 * suffit pas : quelqu'un qui confirme 35 h ne terminait jamais le guide.
 */
const CLE_CAPACITE = "ocrm:capacite-choisie";

export const noterCapaciteChoisie = () => {
  try {
    window.localStorage.setItem(CLE_CAPACITE, "1");
  } catch {
    /* stockage bloqué : sans conséquence */
  }
};

export const capaciteDejaChoisie = () => {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(CLE_CAPACITE) === "1";
  } catch {
    return false;
  }
};
