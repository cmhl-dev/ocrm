/**
 * Mises à jour en direct : `GET /api/flux?espace=…&onglet=…`.
 *
 * Connexion gardée ouverte (Server-Sent Events) par laquelle le serveur
 * signale ce qui vient de changer dans l'espace. Voir `bus.ts` pour l'émission
 * et `src/lib/direct.ts` pour la réception.
 *
 * Messages :
 * - `change` : { sujets: ["tasks", …] } — listes à relire ;
 * - `acces`  : le rôle a changé ou l'accès est retiré — tout est à relire.
 */
import { userFromToken, type SessionUser } from "./auth";
import { abonner, type Lot } from "./bus";
import { roleDans } from "./espaces";
import type { Ctx } from "./tables";

/** Sous le délai d'inactivité habituel des proxys (30 à 60 s). */
const BATTEMENT_MS = 25_000;
const MAX_PAR_COMPTE = 20;

type Connexion = { userId: string; battre: () => void; fermer: () => void };

const global_ = globalThis as { __ocrmFlux?: Set<Connexion> };
const connexions = (global_.__ocrmFlux ??= new Set());

let battement: ReturnType<typeof setInterval> | undefined;
function surveiller() {
  if (connexions.size === 0) {
    clearInterval(battement);
    battement = undefined;
  } else if (!battement) {
    battement = setInterval(() => {
      for (const c of [...connexions]) c.battre();
    }, BATTEMENT_MS);
    battement.unref();
  }
}

// À l'arrêt du serveur, ces connexions ne se termineraient jamais d'elles-mêmes
// et retarderaient l'extinction. Rien en développement : Vite gère ses signaux.
if (import.meta.env.PROD) {
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      for (const c of [...connexions]) c.fermer();
      // Écouter un signal annule l'arrêt par défaut : si personne d'autre ne
      // s'en charge, c'est à nous de terminer.
      if (process.listenerCount(signal) === 0) process.exit(0);
    });
  }
}

/** Renvoie la réponse en flux, ou `null` si le compte a trop de connexions ouvertes. */
export function ouvrirFlux(
  request: Request,
  user: SessionUser,
  jeton: string | undefined,
  ctx: Ctx,
): Response | null {
  if ([...connexions].filter((c) => c.userId === user.id).length >= MAX_PAR_COMPTE) return null;

  const encodeur = new TextEncoder();
  let connexion: Connexion | undefined;

  const corps = new ReadableStream<Uint8Array>({
    start(controleur) {
      let role = ctx.role;
      let ouverte = true;

      const envoyer = (texte: string) => {
        if (!ouverte) return;
        try {
          controleur.enqueue(encodeur.encode(texte));
        } catch {
          fermer();
        }
      };
      const message = (type: string, donnees: unknown) =>
        envoyer(`event: ${type}\ndata: ${JSON.stringify(donnees)}\n\n`);

      /** Rôle relu à chaque fois : un membre retiré ne reçoit plus rien. */
      const verifierRole = () => {
        const actuel = roleDans(user.id, ctx.workspaceId);
        if (actuel === role) return true;
        message("acces", { role: actuel });
        if (actuel) role = actuel;
        else fermer();
        return actuel !== null;
      };

      const desabonner = abonner(ctx.workspaceId, (lot: Lot) => {
        if (!verifierRole()) return;
        const sujets = [...lot]
          // L'onglet à l'origine du changement s'est déjà mis à jour.
          .filter(([, onglets]) => [...onglets].some((o) => o === null || o !== ctx.onglet))
          .map(([sujet]) => sujet)
          .filter((s) => s !== "transactions" || role === "proprietaire");
        if (sujets.length > 0) message("change", { sujets });
      });

      function fermer() {
        if (!ouverte) return;
        ouverte = false;
        desabonner();
        if (connexion) connexions.delete(connexion);
        surveiller();
        try {
          controleur.close();
        } catch {
          /* déjà fermé par le navigateur */
        }
      }

      connexion = {
        userId: user.id,
        fermer,
        battre() {
          // Session fermée ou expirée entre-temps : la connexion ne survit pas.
          if (userFromToken(jeton)?.id !== user.id) return fermer();
          if (verifierRole()) envoyer(": battement\n\n");
        },
      };
      connexions.add(connexion);
      surveiller();
      request.signal.addEventListener("abort", fermer);
      // Premier envoi immédiat : les en-têtes partent, le navigateur sait que c'est ouvert.
      envoyer("retry: 2000\n: ouvert\n\n");
    },
    cancel() {
      connexion?.fermer();
    },
  });

  return new Response(corps, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store, no-transform",
      // Nginx garderait sinon les messages en réserve au lieu de les transmettre.
      "x-accel-buffering": "no",
    },
  });
}
