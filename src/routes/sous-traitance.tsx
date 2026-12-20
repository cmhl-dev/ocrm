import { createFileRoute, Link } from "@tanstack/react-router";

import { Article, LegalPage, Liste } from "@/components/legal-page";
import { CONTACT_DONNEES, SERVICE, SOUS_TRAITANTS, nomEditeur } from "@/lib/legal";

export const Route = createFileRoute("/sous-traitance")({
  head: () => ({
    meta: [
      { title: `Accord de sous-traitance — ${SERVICE.nom}` },
      {
        name: "description",
        content:
          "Conditions dans lesquelles OCRM traite, pour le compte de ses utilisateurs, les données de leurs propres clients.",
      },
      { name: "robots", content: "noindex, follow" },
    ],
  }),
  component: SousTraitance,
});

function SousTraitance() {
  return (
    <LegalPage
      titre="Accord de sous-traitance"
      chapeau="Conditions dans lesquelles nous traitons, pour votre compte, les données personnelles de vos clients. Cet accord répond à l'article 28 du règlement général sur la protection des données."
    >
      <Article titre="1. Pourquoi ce document existe">
        <p>
          Lorsque vous enregistrez un client, un rendez-vous ou une note dans {SERVICE.nom}, vous
          traitez des données personnelles qui ne sont pas les vôtres : ce sont celles de vos
          clients et de vos contacts.
        </p>
        <p>
          Dans cette relation, <strong>vous êtes le responsable de traitement</strong> : vous
          décidez quelles données collecter et pourquoi. <strong>Nous sommes sous-traitant</strong>{" "}
          : nous ne faisons que les héberger et vous permettre de les manipuler. L'article 28 du
          RGPD impose que cette relation soit encadrée par un acte écrit. C'est l'objet du présent
          accord, que vous acceptez en même temps que les{" "}
          <Link to="/conditions-generales" className="text-primary underline underline-offset-2">
            conditions générales
          </Link>
          .
        </p>
      </Article>

      <Article titre="2. Objet, durée et portée">
        <p>
          <strong>Objet.</strong> Hébergement et mise à disposition d'un outil permettant
          d'enregistrer, consulter, modifier et supprimer des données relatives à vos contacts.
        </p>
        <p>
          <strong>Durée.</strong> Toute la durée de vie de votre compte.
        </p>
        <p>
          <strong>Nature des données.</strong> Identité, coordonnées professionnelles, notes,
          historique de rendez-vous et d'échanges, opérations financières rattachées.
        </p>
        <p>
          <strong>Personnes concernées.</strong> Vos clients, prospects, fournisseurs et partenaires
          — c'est-à-dire les personnes que vous choisissez d'enregistrer.
        </p>
      </Article>

      <Article titre="3. Nos engagements">
        <Liste
          items={[
            "Ne traiter les données que sur vos instructions, matérialisées par votre usage du service, et pour aucune finalité propre.",
            "Ne jamais les exploiter à des fins commerciales, publicitaires, statistiques ou d'entraînement de modèles.",
            "Garantir la confidentialité, en n'y donnant accès qu'aux personnes qui en ont strictement besoin, tenues à une obligation de confidentialité.",
            "Mettre en œuvre les mesures de sécurité décrites à l'article 6.",
            "Vous alerter si une instruction nous paraît contraire au règlement.",
            "Vous notifier toute violation de données sans délai injustifié après en avoir pris connaissance, avec les éléments dont nous disposons.",
            "Vous aider, dans la mesure du possible, à répondre aux demandes d'exercice de droits et à vos obligations de sécurité et d'analyse d'impact.",
          ]}
        />
      </Article>

      <Article titre="4. Vos engagements">
        <Liste
          items={[
            "Ne collecter que des données pertinentes et nécessaires à votre activité.",
            "Disposer d'une base légale pour chaque traitement que vous opérez.",
            "Informer vos clients de l'usage que vous faites de leurs données, et du fait qu'elles sont hébergées par un prestataire.",
            "Répondre aux demandes d'accès, de rectification ou d'effacement qu'ils vous adressent — les outils de l'application vous permettent d'y donner suite.",
            "Ne pas enregistrer de données sensibles au sens de l'article 9 du RGPD, le service n'étant pas conçu pour en recevoir.",
          ]}
        />
      </Article>

      <Article titre="5. Sous-traitants ultérieurs">
        <p>
          Vous autorisez le recours aux prestataires suivants, qui interviennent pour l'hébergement
          et le fonctionnement technique du service :
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-[0.06em]">
                <th className="py-2 pr-3 font-semibold">Prestataire</th>
                <th className="py-2 pr-3 font-semibold">Rôle</th>
                <th className="py-2 font-semibold">Localisation</th>
              </tr>
            </thead>
            <tbody>
              {SOUS_TRAITANTS.map((s) => (
                <tr key={s.nom} className="border-b border-border/60 align-top">
                  <td className="py-2 pr-3 font-medium text-foreground">{s.nom}</td>
                  <td className="py-2 pr-3">{s.role}</td>
                  <td className="py-2">{s.lieu}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Tout ajout ou remplacement vous sera signalé avec un préavis raisonnable, pendant lequel
          vous pourrez formuler des objections. À défaut d'accord, vous pourrez résilier sans frais
          et récupérer vos données.
        </p>
      </Article>

      <Article titre="6. Mesures de sécurité">
        <Liste
          items={[
            "Chiffrement des communications entre le navigateur et le serveur (HTTPS).",
            "Cloisonnement strict par compte, appliqué au niveau de la base de données : une requête émise pour un compte ne peut pas atteindre les données d'un autre.",
            "Authentification par mot de passe stocké sous forme d'empreinte.",
            "Sauvegardes régulières et restaurables.",
            "Journalisation des accès techniques.",
          ]}
        />
      </Article>

      <Article titre="7. Transferts hors Union européenne">
        <p>
          Certains prestataires opèrent des infrastructures situées hors de l'Union européenne. Ces
          transferts sont encadrés par les clauses contractuelles types de la Commission européenne
          ou par une décision d'adéquation.
        </p>
      </Article>

      <Article titre="8. Sort des données en fin de relation">
        <p>
          Avant de fermer votre compte, vous pouvez exporter l'intégralité de vos données depuis
          l'application. La suppression du compte les efface immédiatement de nos systèmes actifs,
          puis des sauvegardes au fil de leur rotation, sauf obligation légale de conservation.
        </p>
        <p>Aucune copie n'est conservée à d'autres fins.</p>
      </Article>

      <Article titre="9. Registre et audit">
        <p>
          Nous tenons le registre des catégories de traitements effectués pour votre compte, prévu à
          l'article 30 du règlement, et le mettons à votre disposition sur demande. Vous pouvez
          également demander les éléments nécessaires pour démontrer le respect du présent accord.
        </p>
      </Article>

      <Article titre="10. Contact">
        <p>
          Toute demande relative au présent accord peut être adressée à {CONTACT_DONNEES.email},
          auprès de {nomEditeur()}.
        </p>
      </Article>
    </LegalPage>
  );
}
