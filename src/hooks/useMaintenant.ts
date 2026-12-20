/**
 * L'heure qu'il est, pour les écrans qui restent ouverts.
 *
 * Une page laissée à l'écran la nuit n'est redessinée par rien : ses données
 * n'ont pas changé. Sans ces horloges, elle affichait au matin la date, les
 * retards et le « prochain rendez-vous » de la veille.
 */
import { useEffect, useState } from "react";

import { aujourdhui } from "@/lib/projets";

/** Rappelle `battre` régulièrement, et dès que l'onglet revient à l'écran. */
function useHorloge(battre: () => void) {
  useEffect(() => {
    const siVisible = () => {
      if (document.visibilityState === "visible") battre();
    };
    const minuterie = setInterval(siVisible, 30_000);
    document.addEventListener("visibilitychange", siVisible);
    return () => {
      clearInterval(minuterie);
      document.removeEventListener("visibilitychange", siVisible);
    };
  }, [battre]);
}

const minuteCourante = () => Math.floor(Date.now() / 60_000);

/** Change à chaque minute. */
export function useMinute(): number {
  const [minute, setMinute] = useState(minuteCourante);
  const [battre] = useState(() => () => setMinute(minuteCourante()));
  useHorloge(battre);
  return minute;
}

/** Date du jour (AAAA-MM-JJ), qui change à minuit. */
export function useJour(): string {
  const [jour, setJour] = useState(aujourdhui);
  const [battre] = useState(() => () => setJour(aujourdhui()));
  useHorloge(battre);
  return jour;
}
