/**
 * Règles de calendrier partagées par l'agenda, le tableau de bord, le plan de
 * charge et les projets : elles doivent toutes compter un événement pareil.
 */
import {
  addDays,
  differenceInMinutes,
  eachDayOfInterval,
  isSameDay,
  parseISO,
  startOfDay,
} from "date-fns";

import type { EventRow } from "./solo";

type Plage = Pick<EventRow, "starts_at" | "ends_at">;

/**
 * Dernier instant réellement occupé. Un rendez-vous de 22 h à minuit finit le
 * jour même : sans ce retrait, il apparaissait aussi le lendemain.
 */
export const finOccupee = (e: Plage) => {
  const debut = parseISO(e.starts_at);
  const fin = parseISO(e.ends_at);
  return fin > debut ? new Date(fin.getTime() - 1) : debut;
};

/** L'événement occupe-t-il ce jour, même commencé la veille ? */
export const occupeLeJour = (e: Plage, jour: Date) => {
  const d = startOfDay(jour).getTime();
  return (
    d >= startOfDay(parseISO(e.starts_at)).getTime() && d <= startOfDay(finOccupee(e)).getTime()
  );
};

export const surPlusieursJours = (e: Plage) => !isSameDay(parseISO(e.starts_at), finOccupee(e));

const weekEnd = (d: Date) => d.getDay() === 0 || d.getDay() === 6;

/**
 * Heures qu'un événement prend sur chaque jour, entre deux dates incluses.
 *
 * - Moins de 24 h : sa durée réelle, partagée à minuit s'il le passe.
 * - Journée entière ou plusieurs jours : au plus une journée de travail par
 *   jour, week-ends exclus — du lundi 9 h au mercredi 18 h, c'est trois
 *   journées, pas 57 heures. Un événement qui ne tombe que le week-end compte.
 */
export function heuresParJour(
  e: Plage & Pick<EventRow, "all_day">,
  depuis: Date,
  jusqua: Date,
  capaciteHebdo: number,
): { jour: Date; heures: number }[] {
  const debut = parseISO(e.starts_at);
  const fin = parseISO(e.ends_at);
  const premier = startOfDay(debut > depuis ? debut : depuis);
  const occupee = finOccupee(e);
  const dernier = startOfDay(occupee < jusqua ? occupee : jusqua);
  if (dernier < premier) return [];

  const court = !e.all_day && differenceInMinutes(fin, debut) <= 24 * 60;
  const journee = capaciteHebdo / 5;
  const seulementWeekEnd =
    differenceInMinutes(fin, debut) <= 48 * 60 && weekEnd(debut) && weekEnd(occupee);

  return eachDayOfInterval({ start: premier, end: dernier }).flatMap((jour) => {
    const lendemain = addDays(jour, 1);
    const reelles =
      differenceInMinutes(fin < lendemain ? fin : lendemain, debut > jour ? debut : jour) / 60;
    if (court) return [{ jour, heures: Math.max(0, reelles) }];
    if (weekEnd(jour) && !seulementWeekEnd) return [];
    return [{ jour, heures: e.all_day ? journee : Math.min(journee, Math.max(0, reelles)) }];
  });
}

/** « 20 min », « 1,5 h », « 12 h » : une petite durée ne s'affiche jamais « 0 h ». */
export const formatHeures = (h: number) => {
  if (h > 0 && h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  const arrondi = h >= 10 ? Math.round(h) : Math.round(h * 10) / 10;
  return `${String(arrondi).replace(".", ",")} h`;
};
