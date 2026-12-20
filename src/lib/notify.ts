import { toast } from "sonner";
import type { ExternalToast } from "sonner";
import { CheckCircle2, CircleAlert, Info, TriangleAlert } from "lucide-react";
import { createElement } from "react";

/**
 * Couche unique de notification : toutes les pages passent par ici pour que
 * le ton, la durée et l'esthétique restent identiques partout.
 */

type Detail = string | Error | ExternalToast | null | undefined | unknown;

function normalize(detail: Detail): ExternalToast {
  if (!detail) return {};
  if (typeof detail === "string") return { description: detail };
  if (detail instanceof Error) return { description: detail.message };
  if (typeof detail === "object") return detail as ExternalToast;
  return { description: String(detail) };
}

const icon = (i: typeof CheckCircle2, className: string) =>
  createElement(i, { className: `size-4 ${className}` });

export function notifySuccess(title: string, detail?: Detail) {
  return toast.success(title, {
    duration: 3500,
    icon: icon(CheckCircle2, "text-success"),
    ...normalize(detail),
  });
}

export function notifyError(title: string, detail?: Detail) {
  return toast.error(title, {
    duration: 6000,
    icon: icon(CircleAlert, "text-destructive"),
    ...normalize(detail),
  });
}

export function notifyWarning(title: string, detail?: Detail) {
  return toast.warning(title, {
    duration: 5000,
    icon: icon(TriangleAlert, "text-warning"),
    ...normalize(detail),
  });
}

export function notifyInfo(title: string, detail?: Detail) {
  return toast(title, {
    duration: 4000,
    icon: icon(Info, "text-primary"),
    ...normalize(detail),
  });
}

/** Erreur de validation de formulaire : même rendu que les autres échecs. */
export function notifyValidation(title: string, detail?: Detail) {
  return notifyWarning(title, detail);
}
