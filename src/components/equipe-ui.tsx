/**
 * Petits éléments d'interface propres aux espaces d'équipe : ils ne
 * s'affichent que dans un espace d'équipe (dans l'espace personnel, tout est
 * de soi et les montrer n'apporterait rien).
 */
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { initialesMembre, nomMembre, useDroits, useMembres, type Membre } from "@/lib/espace";
import { cn } from "@/lib/utils";

/** Valeur du sélecteur pour « personne ». */
export const AUCUN = "none";

/** Responsable d'une tâche ou d'un rendez-vous (membres de l'espace). */
export function ChampResponsable({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const { estEquipe } = useDroits();
  const { data: membres = [] } = useMembres();
  const { user } = useAuth();
  if (!estEquipe) return null;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Responsable</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue placeholder="Personne" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={AUCUN}>Non attribué</SelectItem>
          {membres.map((m) => (
            <SelectItem key={m.id} value={m.id}>
              {nomMembre(m)}
              {m.id === user?.id ? " (moi)" : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** Le membre d'un identifiant, parmi ceux de l'espace actif. */
export function useMembre() {
  const { data: membres = [] } = useMembres();
  return (id: string | null | undefined): Membre | undefined =>
    id ? membres.find((m) => m.id === id) : undefined;
}

/** Pastille aux initiales du responsable (rien hors d'un espace d'équipe). */
export function PastilleResponsable({
  userId,
  className,
}: {
  userId: string | null | undefined;
  className?: string;
}) {
  const { estEquipe } = useDroits();
  const membre = useMembre();
  const { user } = useAuth();
  if (!estEquipe || !userId) return null;
  const m = membre(userId);
  const moi = userId === user?.id;
  return (
    <span
      title={`Responsable : ${nomMembre(m)}${moi ? " (moi)" : ""}`}
      aria-label={`Responsable : ${nomMembre(m)}`}
      className={cn(
        "inline-grid size-6 shrink-0 place-items-center rounded-full text-[10px] font-semibold",
        moi ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground",
        className,
      )}
    >
      {initialesMembre(m)}
    </span>
  );
}

const date = (iso: string) => format(parseISO(iso), "d MMM yyyy 'à' HH:mm", { locale: fr });

/** « Créé par Ana le …, modifié par Ben le … » (espaces d'équipe seulement). */
export function Historique({
  fiche,
  className,
}: {
  fiche: {
    created_by?: string | null;
    updated_by?: string | null;
    created_at: string;
    updated_at: string;
  };
  className?: string;
}) {
  const { estEquipe } = useDroits();
  const membre = useMembre();
  if (!estEquipe) return null;
  const auteur = (id: string | null | undefined) =>
    id ? nomMembre(membre(id)) : "un ancien membre";
  const modifie = fiche.updated_at !== fiche.created_at;
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      Créé par {auteur(fiche.created_by)} le {date(fiche.created_at)}
      {modifie ? ` · modifié par ${auteur(fiche.updated_by)} le ${date(fiche.updated_at)}` : ""}
    </p>
  );
}
