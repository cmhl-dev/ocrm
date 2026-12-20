/**
 * Applique une action à plusieurs fiches en même temps.
 *
 * Une par une, modifier cinquante fiches attendait cinquante allers-retours.
 * Un échec n'arrête pas les autres ; s'il y en a, l'erreur dit combien.
 */
export async function pourChacune<T>(fiches: T[], action: (fiche: T) => Promise<unknown>) {
  const resultats = await Promise.allSettled(fiches.map(action));
  const echecs = resultats.filter((r) => r.status === "rejected");
  if (echecs.length === 0) return;
  const raison = (echecs[0] as PromiseRejectedResult).reason;
  const message = raison instanceof Error ? raison.message : String(raison);
  throw new Error(
    fiches.length === 1 ? message : `${echecs.length} sur ${fiches.length} en échec : ${message}`,
  );
}
