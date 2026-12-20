import { createFileRoute, Link } from "@tanstack/react-router";

import { AuthLayout } from "@/components/auth-layout";

export const Route = createFileRoute("/mot-de-passe-oublie")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Mot de passe oublié — OCRM" },
      {
        name: "description",
        content: "Comment réinitialiser le mot de passe de votre compte OCRM.",
      },
    ],
  }),
  component: ForgotPage,
});

/**
 * L'application est auto-hébergée et n'envoie pas d'e-mails : la
 * réinitialisation passe par un lien à usage unique que l'administrateur du
 * serveur génère en ligne de commande.
 */
function ForgotPage() {
  return (
    <AuthLayout
      title="Mot de passe oublié"
      description="La réinitialisation passe par l'administrateur du serveur."
      footer={
        <Link to="/connexion" className="font-medium text-primary hover:underline">
          Retour à la connexion
        </Link>
      }
    >
      <div className="space-y-3 text-sm text-muted-foreground">
        <p>
          Cette installation n'envoie pas d'e-mails. Demandez à la personne qui gère le serveur de
          générer un lien de réinitialisation (valable une heure) avec la commande&nbsp;:
        </p>
        <pre className="overflow-x-auto rounded-lg bg-secondary/60 px-3 py-2 text-xs text-foreground">
          npm run admin -- reset-link vous@exemple.fr
        </pre>
        <p>
          Avec Docker&nbsp;:{" "}
          <code>docker compose exec crm node scripts/admin.mjs reset-link vous@exemple.fr</code>
        </p>
        <p>Si vous êtes l'administrateur, c'est vous qui lancez cette commande sur le serveur.</p>
      </div>
    </AuthLayout>
  );
}
