import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { AuthLayout } from "@/components/auth-layout";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/lib/api";
import { notifySuccess, notifyError } from "@/lib/notify";

export const Route = createFileRoute("/connexion")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Connexion — OCRM" },
      {
        name: "description",
        content:
          "Connectez-vous à votre espace OCRM pour retrouver votre agenda, vos contacts et vos tâches.",
      },
      { property: "og:title", content: "Connexion — OCRM" },
      { property: "og:description", content: "Accédez à votre espace d'indépendant." },
    ],
  }),
  component: ConnexionPage,
});

function ConnexionPage() {
  const navigate = useNavigate();
  const { session, loading, entrer, signupEnabled } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && session) navigate({ to: "/tableau-de-bord", replace: true });
  }, [loading, session, navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/auth/login", { body: { email, password } });
    } catch (error) {
      setBusy(false);
      notifyError("Connexion impossible", {
        description: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    // Session neuve : on sort de la démo et on oublie le compte précédent.
    await entrer();
    setBusy(false);
    notifySuccess("Bon retour parmi nous !");
    navigate({ to: "/tableau-de-bord", replace: true });
  }

  return (
    <AuthLayout
      title="Connexion"
      description="Content de vous revoir. Entrez vos identifiants."
      footer={
        <div className="space-y-2">
          {signupEnabled && (
            <p>
              Pas encore de compte ?{" "}
              <Link to="/inscription" className="font-medium text-primary hover:underline">
                Créer mon compte
              </Link>
            </p>
          )}
          <p>
            Ou{" "}
            <Link to="/demo" className="font-medium text-primary hover:underline">
              essayez la démo
            </Link>{" "}
            sans vous inscrire.
          </p>
        </div>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Adresse e-mail</Label>
          <Input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="vous@exemple.fr"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Mot de passe</Label>
          <Input
            id="password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Connexion…" : "Se connecter"}
        </Button>
        <Link
          to="/mot-de-passe-oublie"
          className="block text-center text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          Mot de passe oublié ?
        </Link>
      </form>
    </AuthLayout>
  );
}
