import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { AuthLayout } from "@/components/auth-layout";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/lib/api";
import { notifySuccess, notifyError, notifyValidation } from "@/lib/notify";

export const Route = createFileRoute("/inscription")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Créer mon compte — OCRM" },
      {
        name: "description",
        content:
          "Créez votre compte OCRM et centralisez agenda, contacts et tâches de votre activité.",
      },
      { property: "og:title", content: "Créer mon compte — OCRM" },
      { property: "og:description", content: "Rejoignez OCRM, l'espace des indépendants." },
    ],
  }),
  component: InscriptionPage,
});

function InscriptionPage() {
  const navigate = useNavigate();
  const { session, loading, entrer, signupEnabled } = useAuth();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && session) navigate({ to: "/tableau-de-bord", replace: true });
  }, [loading, session, navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      notifyValidation("Mot de passe trop court", { description: "8 caractères minimum." });
      return;
    }
    setBusy(true);
    try {
      await api("/auth/register", {
        body: {
          email,
          password,
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          business_name: businessName.trim(),
        },
      });
    } catch (error) {
      setBusy(false);
      notifyError("Inscription impossible", {
        description: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    // Session neuve : on sort de la démo et on oublie le compte précédent.
    await entrer();
    setBusy(false);
    notifySuccess("Bienvenue sur OCRM !");
    navigate({ to: "/tableau-de-bord", replace: true });
  }

  if (!loading && !signupEnabled) {
    return (
      <AuthLayout
        title="Inscriptions fermées"
        description="Ce serveur n'accepte pas de nouveaux comptes."
        footer={
          <Link to="/connexion" className="font-medium text-primary hover:underline">
            Retour à la connexion
          </Link>
        }
      >
        <p className="text-sm text-muted-foreground">
          Demandez à l'administrateur de ce serveur de vous créer un accès, ou d'ouvrir les
          inscriptions (variable <code>SIGNUP_ENABLED</code>).
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Créer mon compte"
      description="Quelques informations et votre espace est prêt."
      footer={
        <>
          Déjà inscrit ?{" "}
          <Link to="/connexion" className="font-medium text-primary hover:underline">
            Se connecter
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="firstName">Prénom</Label>
            <Input
              id="firstName"
              required
              maxLength={60}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="lastName">Nom</Label>
            <Input
              id="lastName"
              maxLength={60}
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="businessName">Nom de l'activité</Label>
          <Input
            id="businessName"
            maxLength={80}
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder="Studio Léa, freelance design…"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="emailUp">Adresse e-mail</Label>
          <Input
            id="emailUp"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="vous@exemple.fr"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="passwordUp">Mot de passe</Label>
          <Input
            id="passwordUp"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">8 caractères minimum.</p>
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Création…" : "Créer mon compte"}
        </Button>

        {/* Acceptation à l'inscription : c'est ce qui rend les conditions
            opposables. Une case à cocher n'apporterait rien de plus ici, dès
            lors que la mention est claire et placée avant l'engagement. */}
        <p className="text-center text-xs text-muted-foreground">
          En créant un compte, vous acceptez les{" "}
          <Link to="/conditions-generales" className="underline underline-offset-2">
            conditions d'utilisation
          </Link>{" "}
          et la{" "}
          <Link to="/confidentialite" className="underline underline-offset-2">
            politique de confidentialité
          </Link>
          .
        </p>
      </form>
    </AuthLayout>
  );
}
