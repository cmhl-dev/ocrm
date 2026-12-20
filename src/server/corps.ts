/**
 * Lecture bornée du corps d'une requête.
 *
 * On s'arrête dès que la limite est dépassée : sans cela, un envoi de
 * plusieurs gigaoctets, même anonyme, saturerait la mémoire du serveur.
 * Renvoie `null` si le corps dépasse `max` octets.
 */
export async function readLimited(request: Request, max: number): Promise<string | null> {
  const annonce = Number(request.headers.get("content-length") ?? "0");
  if (annonce > max) return null;
  if (!request.body) return "";
  const lecteur = request.body.getReader();
  const morceaux: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await lecteur.cancel();
      return null;
    }
    morceaux.push(value);
  }
  return Buffer.concat(morceaux).toString("utf8");
}
