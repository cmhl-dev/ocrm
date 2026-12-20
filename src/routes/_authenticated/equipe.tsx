import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Link2, LogOut, Trash2, UserMinus, Users } from "lucide-react";

import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/lib/api";
import {
  ROLES,
  memoriserEspace,
  nomMembre,
  roleLabel,
  useDroits,
  useMembres,
  type Role,
} from "@/lib/espace";
import { notifyError, notifySuccess } from "@/lib/notify";

export const Route = createFileRoute("/_authenticated/equipe")({
  head: () => ({ meta: [{ title: "Équipe — OCRM" }] }),
  component: EquipePage,
});

type Invitation = { id: string; hint: string; role: Role; created_at: string; expires_at: string };

const jour = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });

function EquipePage() {
  const { espace, estEquipe, gereEquipe } = useDroits();
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: membres, isLoading } = useMembres();

  const [nom, setNom] = useState<string | null>(null);
  const [roleInvite, setRoleInvite] = useState<Role>("membre");
  const [lien, setLien] = useState<string | null>(null);
  const [copie, setCopie] = useState(false);
  const [aRetirer, setARetirer] = useState<{ id: string; nom: string; soi: boolean } | null>(null);
  const [suppression, setSuppression] = useState(false);
  const [motDePasse, setMotDePasse] = useState("");

  const id = espace?.id ?? "";
  const rafraichir = () => {
    void qc.invalidateQueries({ queryKey: ["membres"] });
    void qc.invalidateQueries({ queryKey: ["espaces"] });
    void qc.invalidateQueries({ queryKey: ["invitations"] });
  };
  const erreur = (titre: string) => (e: unknown) =>
    notifyError(titre, { description: (e as Error).message });

  // La page reflète l'arrivée des invités sans qu'il faille la recharger.
  useEffect(() => {
    const t = window.setInterval(() => {
      void qc.invalidateQueries({ queryKey: ["membres"] });
      void qc.invalidateQueries({ queryKey: ["espaces"] });
      void qc.invalidateQueries({ queryKey: ["invitations"] });
    }, 10_000);
    return () => window.clearInterval(t);
  }, [qc]);

  const invitations = useQuery({
    queryKey: ["invitations", id],
    queryFn: () => api<Invitation[]>(`/espaces/${id}/invitations`),
    enabled: gereEquipe,
  });

  const renommer = useMutation({
    mutationFn: (name: string) => api(`/espaces/${id}`, { method: "PATCH", body: { name } }),
    onSuccess: () => {
      setNom(null);
      rafraichir();
      notifySuccess("Espace renommé");
    },
    onError: erreur("Renommage impossible"),
  });

  const changerRole = useMutation({
    mutationFn: ({ membre, role }: { membre: string; role: Role }) =>
      api(`/espaces/${id}/membres/${membre}`, { method: "PATCH", body: { role } }),
    onSuccess: () => {
      rafraichir();
      notifySuccess("Rôle modifié");
    },
    onError: erreur("Modification impossible"),
  });

  const retirer = useMutation({
    mutationFn: (membre: string) => api(`/espaces/${id}/membres/${membre}`, { method: "DELETE" }),
    onSuccess: (_r, membre) => {
      setARetirer(null);
      if (membre === user?.id) {
        // On vient de quitter l'espace : retour à l'espace personnel.
        memoriserEspace(null);
        qc.clear();
        notifySuccess("Vous avez quitté l'espace");
        navigate({ to: "/tableau-de-bord" });
        return;
      }
      rafraichir();
      notifySuccess("Membre retiré");
    },
    onError: erreur("Action impossible"),
  });

  const inviter = useMutation({
    mutationFn: () =>
      api<{ token: string }>(`/espaces/${id}/invitations`, { body: { role: roleInvite } }),
    onSuccess: ({ token }) => {
      setLien(`${window.location.origin}/rejoindre?invitation=${token}`);
      setCopie(false);
      void qc.invalidateQueries({ queryKey: ["invitations"] });
    },
    onError: erreur("Invitation impossible"),
  });

  const revoquer = useMutation({
    mutationFn: (inv: string) => api(`/espaces/${id}/invitations/${inv}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["invitations"] });
      notifySuccess("Invitation révoquée");
    },
    onError: erreur("Révocation impossible"),
  });

  const supprimer = useMutation({
    mutationFn: () => api(`/espaces/${id}`, { method: "DELETE", body: { password: motDePasse } }),
    onSuccess: () => {
      setSuppression(false);
      memoriserEspace(null);
      qc.clear();
      notifySuccess("Espace supprimé");
      navigate({ to: "/tableau-de-bord" });
    },
    onError: erreur("Suppression impossible"),
  });

  if (!espace) return <Skeleton className="h-64 rounded-xl" />;

  if (!estEquipe) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Équipe" description="Votre espace personnel est privé." />
        <section className="card-soft space-y-3 p-5 text-sm text-muted-foreground">
          <p>
            Pour travailler à plusieurs, créez un espace d'équipe depuis le sélecteur d'espace, en
            haut de la barre latérale : contacts, projets, agenda et tâches y sont partagés avec les
            personnes que vous invitez.
          </p>
          <p>Les finances d'un espace d'équipe restent réservées à ses propriétaires.</p>
        </section>
      </div>
    );
  }

  const nbProprietaires = membres?.filter((m) => m.role === "proprietaire").length ?? 0;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={espace.name}
        description={`Espace d'équipe · vous êtes ${roleLabel(espace.role).toLowerCase()}`}
      />

      {gereEquipe && (
        <section className="card-soft p-5">
          <h2 className="font-semibold">Nom de l'espace</h2>
          <form
            className="mt-3 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (nom?.trim()) renommer.mutate(nom.trim());
            }}
          >
            <Input
              aria-label="Nom de l'espace"
              className="min-w-0 flex-1"
              maxLength={80}
              value={nom ?? espace.name}
              onChange={(e) => setNom(e.target.value)}
            />
            <Button
              type="submit"
              variant="outline"
              disabled={renommer.isPending || !nom?.trim() || nom.trim() === espace.name}
            >
              Renommer
            </Button>
          </form>
        </section>
      )}

      <section className="card-soft mt-4 p-5">
        <h2 className="flex items-center gap-2 font-semibold">
          <Users className="size-4" /> Membres
        </h2>
        {isLoading ? (
          <Skeleton className="mt-3 h-24 rounded-lg" />
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {membres?.map((m) => {
              const soi = m.id === user?.id;
              const dernierProprietaire = m.role === "proprietaire" && nbProprietaires === 1;
              return (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {nomMembre(m)} {soi && <span className="text-muted-foreground">(vous)</span>}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {m.email} · depuis le {jour(m.joined_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {gereEquipe ? (
                      <Select
                        value={m.role}
                        disabled={changerRole.isPending || (soi && dernierProprietaire)}
                        onValueChange={(role) =>
                          changerRole.mutate({ membre: m.id, role: role as Role })
                        }
                      >
                        <SelectTrigger className="w-40" aria-label={`Rôle de ${nomMembre(m)}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ROLES.map((r) => (
                            <SelectItem key={r.value} value={r.value}>
                              {r.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">
                        {roleLabel(m.role)}
                      </span>
                    )}
                    {(gereEquipe || soi) && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={soi ? "Quitter l'espace" : `Retirer ${nomMembre(m)}`}
                        // Seul propriétaire : en nommer un autre d'abord. Dernier
                        // membre : partir effacerait l'espace, ce qui passe par
                        // « Supprimer l'espace » et son mot de passe.
                        disabled={soi && (dernierProprietaire || (membres?.length ?? 0) <= 1)}
                        title={
                          soi && (membres?.length ?? 0) <= 1
                            ? "Vous êtes le dernier membre : utilisez « Supprimer l'espace »."
                            : soi && dernierProprietaire
                              ? "Nommez un autre propriétaire avant de quitter l'espace."
                              : undefined
                        }
                        onClick={() => setARetirer({ id: m.id, nom: nomMembre(m), soi })}
                      >
                        {soi ? <LogOut className="size-4" /> : <UserMinus className="size-4" />}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          {ROLES.map((r) => `${r.label} : ${r.description.toLowerCase()}`).join(" · ")}
        </p>
      </section>

      {gereEquipe && (
        <section className="card-soft mt-4 p-5">
          <h2 className="flex items-center gap-2 font-semibold">
            <Link2 className="size-4" /> Inviter
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Créez un lien d'invitation et transmettez-le à la personne (e-mail, messagerie…). Il
            sert une seule fois, pendant 7 jours, et permet de créer un compte même si les
            inscriptions sont fermées sur ce serveur.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div className="space-y-2">
              <Label htmlFor="invite-role">Rôle</Label>
              <Select value={roleInvite} onValueChange={(r) => setRoleInvite(r as Role)}>
                <SelectTrigger id="invite-role" className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={() => inviter.mutate()} disabled={inviter.isPending}>
              {inviter.isPending ? "Création…" : "Créer un lien d'invitation"}
            </Button>
          </div>

          {lien && (
            <div className="mt-4 space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-4">
              <p className="text-sm font-medium">
                Lien à transmettre — copiez-le maintenant, il ne sera plus affiché.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 break-all rounded-lg bg-background px-3 py-2 text-xs">
                  {lien}
                </code>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(lien);
                      setCopie(true);
                    } catch {
                      notifyError("Copie impossible", {
                        description: "Sélectionnez le lien à la main.",
                      });
                    }
                  }}
                >
                  {copie ? <Check className="size-4" /> : <Copy className="size-4" />}
                  {copie ? "Copié" : "Copier"}
                </Button>
              </div>
            </div>
          )}

          {(invitations.data?.length ?? 0) > 0 && (
            <div className="mt-4">
              <p className="text-sm font-medium">Invitations en attente</p>
              <ul className="mt-1 divide-y divide-border">
                {invitations.data!.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span>
                      {roleLabel(i.role)}{" "}
                      <span className="font-mono text-xs text-muted-foreground">…{i.hint}</span>
                      <span className="text-xs text-muted-foreground">
                        {" "}
                        · expire le {jour(i.expires_at)}
                      </span>
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => revoquer.mutate(i.id)}
                      disabled={revoquer.isPending}
                    >
                      Révoquer
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {gereEquipe && (
        <section className="card-soft mt-4 flex flex-wrap items-start justify-between gap-4 p-5">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-destructive">Supprimer l'espace</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Efface définitivement l'espace et tout ce qu'il contient, pour tous ses membres.
            </p>
          </div>
          <Button
            variant="outline"
            className="border-destructive/40 text-destructive hover:bg-destructive/10"
            onClick={() => {
              setMotDePasse("");
              setSuppression(true);
            }}
          >
            <Trash2 className="size-4" /> Supprimer
          </Button>
        </section>
      )}

      <AlertDialog open={!!aRetirer} onOpenChange={(o) => !o && setARetirer(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {aRetirer?.soi ? "Quitter l'espace ?" : `Retirer ${aRetirer?.nom} ?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {aRetirer?.soi
                ? "Vous n'aurez plus accès à ses données. Un propriétaire pourra vous réinviter."
                : "Cette personne perd l'accès à l'espace. Ses tâches et rendez-vous redeviennent non attribués ; les fiches qu'elle a créées restent."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              disabled={retirer.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (aRetirer) retirer.mutate(aRetirer.id);
              }}
            >
              {aRetirer?.soi ? "Quitter" : "Retirer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={suppression} onOpenChange={setSuppression}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer « {espace.name} » ?</AlertDialogTitle>
            <AlertDialogDescription>
              Contacts, projets, rendez-vous, tâches et opérations de cet espace seront effacés pour
              tous ses membres. Rien ne pourra être récupéré.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="suppression-mdp">Votre mot de passe</Label>
            <Input
              id="suppression-mdp"
              type="password"
              autoComplete="current-password"
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              disabled={!motDePasse || supprimer.isPending}
              onClick={(e) => {
                e.preventDefault();
                supprimer.mutate();
              }}
            >
              {supprimer.isPending ? "Suppression…" : "Supprimer définitivement"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
