import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { AuthLayout } from "@/components/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { notifySuccess, notifyError, notifyValidation } from "@/lib/notify";

type ResetSearch = { token?: string };

export const Route = createFileRoute("/reinitialiser-mot-de-passe")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): ResetSearch =>
    typeof search["token"] === "string" ? { token: search["token"] } : {},
  head: () => ({
    meta: [
      { title: "Nouveau mot de passe — OCRM" },
      {
        name: "description",
        content: "Choisissez un nouveau mot de passe pour votre compte OCRM.",
      },
      { property: "og:title", content: "Nouveau mot de passe — OCRM" },
      { property: "og:description", content: "Sécurisez à nouveau votre compte OCRM." },
    ],
  }),
  component: ResetPage,
});

function ResetPage() {
  const navigate = useNavigate();
  const { token } = Route.useSearch();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      notifyValidation("Mot de passe trop court", { description: "8 caractères minimum." });
      return;
    }
    if (password !== confirm) {
      notifyValidation("Les deux mots de passe ne correspondent pas.");
      return;
    }
    setBusy(true);
    let jetons = 0;
    try {
      const r = await api<{ jetons_revoques?: number }>("/auth/password", {
        body: { token, password },
      });
      jetons = r.jetons_revoques ?? 0;
    } catch (error) {
      setBusy(false);
      notifyError("Modification impossible", {
        description: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    setBusy(false);
    notifySuccess("Mot de passe mis à jour", {
      description:
        jetons > 0
          ? "Connectez-vous avec le nouveau. Vos jetons d'agent IA ont été révoqués : recréez-les si besoin."
          : "Connectez-vous avec le nouveau.",
    });
    navigate({ to: "/connexion", replace: true });
  }

  if (!token) {
    return (
      <AuthLayout
        title="Lien incomplet"
        description="Ce lien de réinitialisation ne contient pas de jeton."
        footer={
          <Link to="/mot-de-passe-oublie" className="font-medium text-primary hover:underline">
            Mot de passe oublié
          </Link>
        }
      >
        <p className="text-sm text-muted-foreground">
          Utilisez le lien complet fourni par l'administrateur du serveur.
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Nouveau mot de passe" description="Choisissez un mot de passe sûr.">
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="np">Nouveau mot de passe</Label>
          <Input
            id="np"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="np2">Confirmation</Label>
          <Input
            id="np2"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Enregistrement…" : "Mettre à jour"}
        </Button>
      </form>
    </AuthLayout>
  );
}
