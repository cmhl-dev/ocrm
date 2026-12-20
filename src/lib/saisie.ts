/**
 * Lecture des nombres et des durées tels qu'on les tape en français.
 *
 * L'application affiche « 1 250,50 € » : elle doit accepter la même écriture
 * en retour. Une saisie illisible renvoie `null`, jamais zéro ni une valeur
 * approchée — à l'appelant de le dire à l'utilisateur plutôt que d'enregistrer
 * autre chose que ce qu'il a tapé.
 */

/** « 1 250,50 », « 1250.5 », « 3 300 € » → nombre ; `null` si vide ou illisible. */
export function lireNombre(saisie: string): number | null {
  const s = saisie.replace(/[\s\u00a0\u202f€]/g, "").replace(",", ".");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Nombre prêt à être remis dans un champ de saisie : virgule décimale, sans séparateur. */
export const nombreEnSaisie = (n: number) => String(n).replace(".", ",");

/**
 * Durée saisie en heures → minutes. Accepte « 1,5 », « 1.5 », « 2 h »,
 * « 1h30 », « 1 h 30 », « 45 min ». `null` si vide ou illisible.
 */
export function lireDureeMinutes(saisie: string): number | null {
  const s = saisie.toLowerCase().replace(/[\s\u00a0\u202f]/g, "");
  if (!s) return null;
  const heuresMinutes = /^(\d+)h(\d{1,2})?(?:min|mn|m)?$/.exec(s);
  if (heuresMinutes) {
    const reste = Number(heuresMinutes[2] ?? 0);
    // « 1h75 » n'est pas une durée : on ne devine pas ce qui était voulu.
    return reste > 59 ? null : Number(heuresMinutes[1]) * 60 + reste;
  }
  const minutes = /^(\d+)(?:min|mn|m)$/.exec(s);
  if (minutes) return Number(minutes[1]);
  const heures = lireNombre(s.replace(/h(?:eures?)?$/, ""));
  return heures === null ? null : Math.round(heures * 60);
}

/**
 * Minutes → texte relisible par `lireDureeMinutes` : « 1,5 » pour 90 minutes,
 * « 0h20 » quand la durée ne tombe pas sur un quart d'heure (20 minutes en
 * heures décimales donnerait 0,3333333333333333).
 */
export function dureeEnSaisie(minutes: number): string {
  const heures = minutes / 60;
  if (Number.isInteger(heures * 4)) return nombreEnSaisie(heures);
  return `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, "0")}`;
}
