/**
 * Informations légales — source unique.
 *
 * Les quatre pages légales lisent toutes ce fichier. Une identité recopiée
 * dans quatre documents finit par diverger, et un document légal qui se
 * contredit lui-même ne protège personne.
 *
 * L'éditeur est la personne ou la société qui exploite CETTE installation, pas
 * l'auteur du logiciel. Les valeurs marquées `A_COMPLETER` ne peuvent donc pas
 * être devinées : elles engagent l'éditeur. Tant qu'elles restent en place,
 * chaque page affiche un bandeau d'avertissement — voir `champsManquants`.
 */

export const A_COMPLETER = "[à compléter]";

/** Date de dernière révision des textes, affichée en pied de chaque page. */
export const DERNIERE_MAJ = "3 août 2026";

export const SERVICE = {
  nom: "OCRM",
  description:
    "un service en ligne de pilotage d'activité destiné aux travailleurs indépendants, réunissant agenda, contacts, tâches, suivi de trésorerie et plan de charge",
};

/**
 * L'éditeur du service. À renseigner avant toute mise en ligne : l'article 6
 * de la loi pour la confiance dans l'économie numérique impose que ces
 * mentions soient accessibles à tout visiteur.
 */
export const EDITEUR = {
  // Attention : il s'agit de l'identité *juridique*, pas de la marque.
  // Un nom commercial ne convient que s'il s'agit d'une société immatriculée
  // sous ce nom. Pour une entreprise individuelle ou un micro-entrepreneur,
  // l'éditeur est la personne physique — nom et prénom —, le nom commercial
  // étant à mentionner en complément.
  denomination: A_COMPLETER as string,
  formeJuridique: A_COMPLETER,
  capital: "", // Sociétés uniquement. Laisser vide pour une entreprise individuelle.
  representant: A_COMPLETER,
  directeurPublication: A_COMPLETER,
  siret: A_COMPLETER,
  rcs: "", // Ville du greffe, si immatriculation au RCS.
  tva: "", // Numéro intracommunautaire, si assujetti.
  adresse: A_COMPLETER,
  codePostal: A_COMPLETER,
  ville: A_COMPLETER,
  pays: "France",
  email: A_COMPLETER as string,
  telephone: "",
};

/** Contact pour les demandes relatives aux données personnelles. */
export const CONTACT_DONNEES = {
  email: A_COMPLETER as string,
  /** Un délégué à la protection des données n'est pas obligatoire ici. */
  dpo: "",
};

/**
 * Prestataires techniques.
 *
 * Cette liste est tirée du code, pas d'une intention : elle décrit les flux
 * réellement en place. Toute intégration ajoutée devra y figurer.
 */
export const SOUS_TRAITANTS = [
  {
    nom: "Hébergeur du serveur",
    role: "Hébergement de l'application et de sa base de données (fichier SQLite sur le serveur de l'éditeur)",
    lieu: "Lieu du serveur à confirmer",
    donnees: "Compte, contenu saisi dans l'application, adresse IP, journaux de connexion",
  },
  {
    nom: "Google Fonts",
    role: "Chargement des polices de caractères",
    lieu: "États-Unis",
    donnees: "Adresse IP du visiteur",
  },
] as const;

/** Hébergeur du serveur (VPS ou machine locale) : à renseigner par l'éditeur. */
export const HEBERGEUR = {
  nom: A_COMPLETER,
  adresse: A_COMPLETER,
  site: A_COMPLETER,
};

/** Les champs encore à renseigner, pour l'avertissement affiché en tête de page. */
export function champsManquants(): string[] {
  const manque: string[] = [];
  const verifier = (source: Record<string, string>, prefixe: string) => {
    for (const [cle, valeur] of Object.entries(source)) {
      if (valeur === A_COMPLETER) manque.push(`${prefixe}.${cle}`);
    }
  };
  verifier(EDITEUR, "éditeur");
  verifier(CONTACT_DONNEES, "contact");
  verifier(HEBERGEUR, "hébergeur");
  return manque;
}

/** L'éditeur en une ligne, tel qu'il apparaît dans le corps des textes. */
export const nomEditeur = () =>
  EDITEUR.denomination === A_COMPLETER ? `l'éditeur ${A_COMPLETER}` : EDITEUR.denomination;

/** L'adresse postale complète, sur une ligne. */
export const adresseEditeur = () => {
  const lignes: string[] = [EDITEUR.adresse, EDITEUR.codePostal, EDITEUR.ville];
  if (lignes.includes(A_COMPLETER)) return `adresse ${A_COMPLETER}`;
  return [EDITEUR.adresse, `${EDITEUR.codePostal} ${EDITEUR.ville}`, EDITEUR.pays]
    .filter((s) => s.trim())
    .join(", ");
};
