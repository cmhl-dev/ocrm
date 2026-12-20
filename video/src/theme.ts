/** Rythme de la vidéo de présentation d'OCRM (`Presentation.tsx`). */
export const FPS = 30;

/**
 * Format 16:9.
 *
 * Les scènes se recouvrent de `FONDU_PRESENTATION` images : aucune coupe
 * franche. `scripts/musique.mjs --presentation` recopie ces repères.
 */
export const FONDU_PRESENTATION = 20;

/** Durée d'un module dans le défilé, recouvrement non compris. */
export const PAS_MODULE = 112;

export const MODULES = [
  {
    fichier: "app-bureau-agenda.png",
    nom: "Agenda",
    titre: "Un agenda qui voit les conflits",
    phrase: "Mois, semaine ou liste : les chevauchements sautent aux yeux.",
    puces: ["Vue mois, semaine, liste", "Chevauchements signalés"],
    defilement: 25,
  },
  {
    fichier: "app-bureau-contacts.png",
    nom: "Contacts",
    titre: "Un mini-CRM, pas un carnet",
    phrase: "Clients, prospects, partenaires : chacun avec son historique.",
    puces: ["Étiquettes et catégories", "Recherche instantanée"],
    defilement: 60,
  },
  {
    fichier: "app-bureau-taches.png",
    nom: "Tâches",
    titre: "Liste ou kanban, au choix",
    phrase: "Glissez une carte, cochez une tâche : c'est enregistré.",
    puces: ["Priorités et échéances", "Actions groupées"],
    defilement: 30,
  },
  {
    fichier: "app-bureau-plan-de-charge.png",
    nom: "Plan de charge",
    titre: "Savoir avant de dire oui",
    phrase: "Huit semaines de visibilité sur ce qui est pris, et ce qu'il reste.",
    puces: ["Capacité par semaine", "Surcharge signalée"],
    defilement: 120,
  },
  {
    fichier: "app-bureau-finances.png",
    nom: "Finances",
    titre: "Ce qui rentre, ce qui sort",
    phrase: "Encaissements, dépenses et marge de chaque projet.",
    puces: ["Solde du mois", "Marge par projet"],
    defilement: 80,
  },
] as const;

const DUREE_MODULES = MODULES.length * PAS_MODULE + FONDU_PRESENTATION;

export const PRESENTATION = {
  ouverture: { from: 0, duration: 130 },
  dispersion: { from: 110, duration: 200 },
  tableau: { from: 290, duration: 210 },
  modules: { from: 480, duration: DUREE_MODULES },
  direct: { from: 480 + DUREE_MODULES - FONDU_PRESENTATION, duration: 230 },
  atouts: { from: 480 + DUREE_MODULES + 190, duration: 170 },
  final: { from: 480 + DUREE_MODULES + 340, duration: 160 },
} as const;

export const TOTAL_PRESENTATION = PRESENTATION.final.from + PRESENTATION.final.duration;
