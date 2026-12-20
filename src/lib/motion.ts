import { useEffect, useLayoutEffect } from "react";

/**
 * `useLayoutEffect` côté client, `useEffect` côté serveur.
 *
 * Les animations d'entrée posent leur état initial avant la peinture : sans ça,
 * la page apparaîtrait d'abord finie, puis sauterait au début de l'animation.
 * `useLayoutEffect` seul déclencherait un avertissement au rendu serveur.
 */
export const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * L'utilisateur demande-t-il moins de mouvement ?
 *
 * Dans ce cas on n'anime rien du tout : le contenu est déjà écrit dans le HTML
 * rendu côté serveur, il reste simplement visible tel quel.
 */
export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
