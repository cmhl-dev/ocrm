/**
 * Mises à jour en direct : les changements des collègues, d'un autre appareil
 * ou d'un agent IA apparaissent sans recharger (voir `src/server/flux.ts`).
 *
 * Seul l'onglet visible garde une connexion : un navigateur n'en autorise que
 * six par site en HTTP simple, des onglets oubliés bloqueraient l'application.
 * En revenant sur un onglet, tout est relu d'un coup.
 */
import { useEffect } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";

import { ONGLET } from "./api";
import { rafraichir, type TableSuivie } from "./data";
import { isDemo } from "./demo";
import { useEspaceActif } from "./espace";

/** Un aller-retour rapide vers un autre onglet ne coupe pas la connexion. */
const GRACE_MASQUE = 10_000;
/** Sans connexion (proxy qui la refuse, coupure), on relit à ce rythme. */
const REPLI = 20_000;
const REPRISE_MAX = 30_000;
/** Une connexion qui s'ouvre et retombe sans cesse ne relit pas plus souvent. */
const ENTRE_RELECTURES = 10_000;

const TABLES: ReadonlySet<string> = new Set<TableSuivie>([
  "contacts",
  "projects",
  "events",
  "tasks",
  "transactions",
]);

function appliquer(qc: QueryClient, sujets: string[]) {
  for (const sujet of sujets) {
    if (TABLES.has(sujet)) rafraichir(qc, sujet as TableSuivie);
    else if (sujet === "membres") {
      for (const cle of ["membres", "espaces", "profile"]) {
        void qc.invalidateQueries({ queryKey: [cle] });
      }
    } else void qc.invalidateQueries({ queryKey: [sujet] });
  }
}

function lireSujets(donnees: string): string[] {
  try {
    const { sujets } = JSON.parse(donnees) as { sujets?: unknown };
    return Array.isArray(sujets) ? sujets.filter((s) => typeof s === "string") : [];
  } catch {
    return [];
  }
}

/** Suit l'espace actif tant que l'application est à l'écran. */
export function useDirect() {
  const qc = useQueryClient();
  const espace = useEspaceActif().actif?.id;

  useEffect(() => {
    if (!espace || isDemo()) return;
    let source: EventSource | null = null;
    let dejaOuvert = false;
    let echecs = 0;
    let reprise: ReturnType<typeof setTimeout> | undefined;
    let masque: ReturnType<typeof setTimeout> | undefined;

    const toutRelire = () => void qc.invalidateQueries();

    let relueLe = 0;
    let relecture: ReturnType<typeof setTimeout> | undefined;
    /** Après une reprise : tout de suite si la dernière relecture est ancienne, sinon un peu plus tard. */
    const relireApresReprise = () => {
      clearTimeout(relecture);
      const attente = Math.max(0, relueLe + ENTRE_RELECTURES - Date.now());
      relecture = setTimeout(() => {
        relueLe = Date.now();
        toutRelire();
      }, attente);
    };

    const fermer = () => {
      clearTimeout(reprise);
      source?.close();
      source = null;
    };

    const ouvrir = () => {
      fermer();
      const s = new EventSource(
        `/api/flux?espace=${encodeURIComponent(espace)}&onglet=${encodeURIComponent(ONGLET)}`,
      );
      source = s;
      s.onopen = () => {
        echecs = 0;
        // Connexion rétablie : des changements ont pu passer entre-temps.
        if (dejaOuvert) relireApresReprise();
        dejaOuvert = true;
      };
      s.addEventListener("change", (e) => appliquer(qc, lireSujets((e as MessageEvent).data)));
      // Rôle modifié ou accès retiré : menus, finances et listes en dépendent.
      s.addEventListener("acces", toutRelire);
      s.onerror = () => {
        // Le navigateur reprend seul après une coupure, mais abandonne quand le
        // serveur a répondu par une erreur : on relance alors, de plus en plus tard.
        if (s.readyState !== EventSource.CLOSED || source !== s) return;
        source = null;
        echecs += 1;
        reprise = setTimeout(ouvrir, Math.min(REPRISE_MAX, 2000 * 2 ** echecs));
      };
    };

    const surVisibilite = () => {
      clearTimeout(masque);
      if (document.visibilityState === "hidden") {
        masque = setTimeout(fermer, GRACE_MASQUE);
      } else if (!source) {
        ouvrir();
      }
    };

    const repli = setInterval(() => {
      const enLigne = source?.readyState === EventSource.OPEN;
      if (!enLigne && document.visibilityState === "visible") toutRelire();
    }, REPLI);

    if (document.visibilityState === "visible") ouvrir();
    document.addEventListener("visibilitychange", surVisibilite);
    return () => {
      document.removeEventListener("visibilitychange", surVisibilite);
      clearInterval(repli);
      clearTimeout(masque);
      clearTimeout(relecture);
      fermer();
    };
  }, [espace, qc]);
}
