import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { AuthLayout } from "@/components/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/lib/api";
import { stopDemo } from "@/lib/demo";
import { memoriserEspace, roleLabel, type Role } from "@/lib/espace";
import { notifyError, notifySuccess } from "@/lib/notify";

type Search = { invitation?: string };
type Apercu = { espace: string; role: Role; invite_par: string };

export const Route = createFileRoute("/rejoindre")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): Search =>
    typeof s["invitation"] === "string" ? { invitation: s["invitation"] } : {},
  head: () => ({
    meta: [{ title: "Rejoindre un espace — OCRM" }, { name: "robots", content: "noindex" }],
  }),
  component: RejoindrePage,
});

/**
 * Arrivée par un lien d'invitation : on montre l'espace et le rôle proposés,
 * puis on rejoint — avec le compte déjà connecté, en se connectant, ou en
 * créant un compte (possible même si les inscriptions sont fermées).
 */
function RejoindrePage() {
  const { invitation = "" } = Route.useSearch();
  const { user, loading, entrer: ouvrirSession } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [mode, setMode] = useState<"inscription" | "connexion">("inscription");
  const [prenom, setPrenom] = useState("");
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [enCours, setEnCours] = useState(false);
  // Une fois l'espace rejoint, l'invitation est consommée : son aperçu, relu
  // après la purge du cache, répondrait « invalide » le temps de la redirection.
  const [fini, setFini] = useState(false);

  const apercu = useQuery({
    queryKey: ["invitation", invitation],
    queryFn: () => api<Apercu>(`/invitations/${encodeURIComponent(invitation)}`),
    enabled: !!invitation,
    retry: false,
  });

  const entrer = (workspaceId: string, nom: string, dejaMembre = false) => {
    setFini(true);
    // Un passage par la démonstration ne doit pas masquer l'espace rejoint.
    stopDemo();
    memoriserEspace(workspaceId);
    qc.clear();
    // Déjà membre : rien n'a changé, et le lien reste valable pour son destinataire.
    notifySuccess(dejaMembre ? `Vous êtes déjà membre de « ${nom} »` : `Bienvenue dans « ${nom} »`);
    navigate({ to: "/tableau-de-bord", replace: true });
  };

  async function rejoindre() {
    setEnCours(true);
    try {
      const r = await api<{ workspace_id: string; name: string; deja_membre?: boolean }>(
        `/invitations/${encodeURIComponent(invitation)}`,
        { body: {} },
      );
      entrer(r.workspace_id, r.name, r.deja_membre === true);
    } catch (e) {
      notifyError("Impossible de rejoindre", { description: (e as Error).message });
    } finally {
      setEnCours(false);
    }
  }

  async function soumettre(e: React.FormEvent) {
    e.preventDefault();
    setEnCours(true);
    try {
      if (mode === "inscription") {
        const r = await api<{ espace: { workspace_id: string; name: string } | null }>(
          "/auth/register",
          { body: { email, password: motDePasse, first_name: prenom.trim(), invitation } },
        );
        setFini(true);
        await ouvrirSession();
        if (r.espace) entrer(r.espace.workspace_id, r.espace.name);
        else {
          // Invitation devenue invalide entre-temps : le compte existe quand même.
          notifySuccess("Compte créé", {
            description: "L'invitation n'était plus valable : demandez un nouveau lien.",
          });
          navigate({ to: "/tableau-de-bord", replace: true });
        }
      } else {
        await api("/auth/login", { body: { email, password: motDePasse } });
        await ouvrirSession();
        await rejoindre();
      }
    } catch (err) {
      notifyError(mode === "inscription" ? "Inscription impossible" : "Connexion impossible", {
        description: (err as Error).message,
      });
    } finally {
      setEnCours(false);
    }
  }

  if (fini) {
    return (
      <AuthLayout title="Invitation" description="Ouverture de l'espace…">
        <div />
      </AuthLayout>
    );
  }

  if (!invitation || apercu.isError) {
    return (
      <AuthLayout
        title="Invitation invalide"
        description="Ce lien a expiré, a déjà servi, ou a été révoqué."
        footer={
          <Link to="/connexion" className="font-medium text-primary hover:underline">
            Aller à la connexion
          </Link>
        }
      >
        <p className="text-sm text-muted-foreground">
          Demandez un nouveau lien à un propriétaire de l'espace.
        </p>
      </AuthLayout>
    );
  }

  if (!apercu.data || loading) {
    return (
      <AuthLayout title="Invitation" description="Chargement…">
        <div />
      </AuthLayout>
    );
  }

  const { espace, role, invite_par } = apercu.data;
  const description = `${invite_par} vous invite à rejoindre « ${espace} » en tant que ${roleLabel(role).toLowerCase()}.`;

  if (user) {
    return (
      <AuthLayout title={`Rejoindre « ${espace} »`} description={description}>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Vous êtes connecté avec{" "}
            <span className="font-medium text-foreground">{user.email}</span>. Votre espace
            personnel reste privé.
          </p>
          <Button className="w-full" onClick={() => void rejoindre()} disabled={enCours}>
            {enCours ? "Un instant…" : "Rejoindre l'espace"}
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={`Rejoindre « ${espace} »`}
      description={description}
      footer={
        <button
          type="button"
          className="font-medium text-primary hover:underline"
          onClick={() => setMode(mode === "inscription" ? "connexion" : "inscription")}
        >
          {mode === "inscription" ? "J'ai déjà un compte" : "Créer un compte"}
        </button>
      }
    >
      <form onSubmit={soumettre} className="space-y-4">
        {mode === "inscription" && (
          <div className="space-y-2">
            <Label htmlFor="rj-prenom">Prénom</Label>
            <Input
              id="rj-prenom"
              required
              maxLength={60}
              value={prenom}
              onChange={(e) => setPrenom(e.target.value)}
            />
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="rj-email">Adresse e-mail</Label>
          <Input
            id="rj-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="rj-mdp">Mot de passe</Label>
          <Input
            id="rj-mdp"
            type="password"
            required
            minLength={mode === "inscription" ? 8 : undefined}
            autoComplete={mode === "inscription" ? "new-password" : "current-password"}
            value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={enCours}>
          {enCours
            ? "Un instant…"
            : mode === "inscription"
              ? "Créer mon compte et rejoindre"
              : "Me connecter et rejoindre"}
        </Button>
      </form>
    </AuthLayout>
  );
}
