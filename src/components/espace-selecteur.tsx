import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Plus, User, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { isDemo } from "@/lib/demo";
import { roleLabel, useEspaceActif, type Espace } from "@/lib/espace";
import { notifyError, notifySuccess } from "@/lib/notify";
import { cn } from "@/lib/utils";

const Icone = ({ espace, className }: { espace: Espace; className?: string }) =>
  espace.kind === "equipe" ? <Users className={className} /> : <User className={className} />;

/**
 * Sélecteur d'espace : l'espace personnel et les espaces d'équipe, avec le rôle
 * qu'on y tient. Changer d'espace vide les données affichées et ramène au
 * tableau de bord, pour ne jamais mélanger deux espaces à l'écran.
 */
export function SelecteurEspace({ compact = false }: { compact?: boolean }) {
  const { espaces, actif, changer } = useEspaceActif();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [creation, setCreation] = useState(false);
  const [nom, setNom] = useState("");
  const [enCours, setEnCours] = useState(false);

  if (isDemo() || !actif) return null;

  const aller = (id: string) => {
    if (id === actif.id) return;
    changer(id);
    navigate({ to: "/tableau-de-bord" });
  };

  async function creer(e: React.FormEvent) {
    e.preventDefault();
    setEnCours(true);
    try {
      const espace = await api<Espace>("/espaces", { body: { name: nom } });
      await qc.invalidateQueries({ queryKey: ["espaces"] });
      setCreation(false);
      setNom("");
      changer(espace.id);
      notifySuccess("Espace d'équipe créé", {
        description: "Invitez vos collègues depuis la page Équipe.",
      });
      navigate({ to: "/equipe" });
    } catch (err) {
      notifyError("Création impossible", { description: (err as Error).message });
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Espace actif : ${actif.name}. Changer d'espace`}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-2xl bg-sidebar-accent/60 text-left transition-colors hover:bg-sidebar-accent",
              compact ? "px-2.5 py-1.5" : "px-3 py-2.5",
            )}
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
              <Icone espace={actif} className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-sidebar-foreground">
                {actif.name}
              </span>
              {!compact && (
                <span className="block truncate text-xs text-muted-foreground">
                  {actif.kind === "equipe"
                    ? `${roleLabel(actif.role)} · ${actif.members} membre${actif.members > 1 ? "s" : ""}`
                    : "Privé"}
                </span>
              )}
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>Espaces</DropdownMenuLabel>
          {espaces.map((e) => (
            <DropdownMenuItem key={e.id} onSelect={() => aller(e.id)} className="gap-2.5">
              <Icone espace={e} className="size-4 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{e.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {e.kind === "equipe" ? roleLabel(e.role) : "Privé"}
                </span>
              </span>
              {e.id === actif.id && <Check className="size-4 text-primary" />}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          {actif.kind === "equipe" && (
            <DropdownMenuItem asChild className="gap-2.5">
              <Link to="/equipe">
                <Users className="size-4" /> Équipe et invitations
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setCreation(true)} className="gap-2.5">
            <Plus className="size-4" /> Créer un espace d'équipe
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={creation} onOpenChange={setCreation}>
        <DialogContent>
          <form onSubmit={creer}>
            <DialogHeader>
              <DialogTitle>Nouvel espace d'équipe</DialogTitle>
              <DialogDescription>
                Contacts, projets, agenda et tâches y sont partagés avec les membres que vous
                invitez. Votre espace personnel reste privé.
              </DialogDescription>
            </DialogHeader>
            <div className="my-4 space-y-2">
              <Label htmlFor="espace-nom">Nom de l'espace</Label>
              <Input
                id="espace-nom"
                required
                maxLength={80}
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                placeholder="Agence Nord, Collectif Atelier…"
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setCreation(false)}>
                Annuler
              </Button>
              <Button type="submit" disabled={enCours || !nom.trim()}>
                {enCours ? "Création…" : "Créer l'espace"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
