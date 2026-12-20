import { createFileRoute, Link } from "@tanstack/react-router";

import { Article, LegalPage, Liste } from "@/components/legal-page";
import { CONTACT_DONNEES, SERVICE, SOUS_TRAITANTS, adresseEditeur, nomEditeur } from "@/lib/legal";

export const Route = createFileRoute("/confidentialite")({
  head: () => ({
    meta: [
      { title: `Politique de confidentialité — ${SERVICE.nom}` },
      {
        name: "description",
        content: `Quelles données ${SERVICE.nom} traite, pourquoi, combien de temps, et quels sont vos droits.`,
      },
      { name: "robots", content: "noindex, follow" },
    ],
  }),
  component: Confidentialite,
});

function Confidentialite() {
  return (
    <LegalPage
      titre="Politique de confidentialité"
      chapeau="Quelles données nous traitons, pour quelles raisons, combien de temps nous les gardons, et comment exercer vos droits."
    >
      <Article titre="1. Responsable du traitement">
        <p>
          Le responsable du traitement est {nomEditeur()}, {adresseEditeur()}. Pour toute question
          relative à vos données : {CONTACT_DONNEES.email}.
        </p>
        <p>
          Cette politique décrit le traitement de <strong>vos</strong> données en tant
          qu'utilisateur du service. Les données que vous enregistrez sur vos propres clients
          relèvent d'un autre régime : vous en êtes le responsable, nous n'en sommes que le
          sous-traitant. Ce point est traité dans l'
          <Link to="/sous-traitance" className="text-primary underline underline-offset-2">
            accord de sous-traitance
          </Link>
          .
        </p>
      </Article>

      <Article titre="2. Données traitées">
        <p>
          <strong>Données de compte.</strong> Adresse électronique, mot de passe sous forme
          chiffrée, nom, prénom, nom d'activité. Elles sont nécessaires à la création et à la
          sécurisation du compte.
        </p>
        <p>
          <strong>Données saisies dans l'application.</strong> Rendez-vous, contacts, tâches,
          opérations financières, paramètres. Elles sont conservées pour vous être restituées.
          Celles d'un espace d'équipe sont visibles par ses membres (les finances par ses
          propriétaires seulement), avec le nom de qui a créé ou modifié chaque fiche ; celles de
          votre espace personnel ne sont visibles que de vous.
        </p>
        <p>
          <strong>Données techniques.</strong> Adresse IP, date et heure de connexion, type de
          navigateur, journaux d'erreur. Elles servent à faire fonctionner le service et à
          diagnostiquer les incidents.
        </p>
        <p>
          Nous ne collectons aucune donnée sensible au sens de l'article 9 du RGPD, et le service
          n'est pas destiné aux mineurs.
        </p>
      </Article>

      <Article titre="3. Finalités et bases légales">
        <Liste
          items={[
            <>
              <strong>Fournir le service et gérer votre compte</strong> — exécution du contrat que
              forment les conditions générales.
            </>,
            <>
              <strong>Assurer la sécurité et prévenir les abus</strong> — intérêt légitime à
              protéger le service et ses utilisateurs.
            </>,
            <>
              <strong>Diagnostiquer les pannes et améliorer la fiabilité</strong> — intérêt légitime
              à maintenir un service qui fonctionne.
            </>,
            <>
              <strong>Vous écrire au sujet de votre compte</strong> — exécution du contrat. Les
              messages purement commerciaux supposent votre consentement préalable et restent
              désinscriptibles.
            </>,
            <>
              <strong>Répondre à une obligation légale</strong> — conservation de certaines
              informations lorsque la loi l'impose.
            </>,
          ]}
        />
      </Article>

      <Article titre="4. Destinataires et prestataires">
        <p>
          Vos données ne sont ni vendues, ni louées, ni cédées. Elles sont accessibles à l'éditeur
          et aux prestataires techniques strictement nécessaires au fonctionnement du service :
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-[0.06em]">
                <th className="py-2 pr-3 font-semibold">Prestataire</th>
                <th className="py-2 pr-3 font-semibold">Rôle</th>
                <th className="py-2 font-semibold">Données</th>
              </tr>
            </thead>
            <tbody>
              {SOUS_TRAITANTS.map((s) => (
                <tr key={s.nom} className="border-b border-border/60 align-top">
                  <td className="py-2 pr-3 font-medium text-foreground">{s.nom}</td>
                  <td className="py-2 pr-3">{s.role}</td>
                  <td className="py-2">{s.donnees}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Certains de ces prestataires sont établis hors de l'Union européenne. Les transferts
          correspondants sont encadrés par les clauses contractuelles types de la Commission
          européenne ou par une décision d'adéquation.
        </p>
      </Article>

      <Article titre="5. Polices de caractères">
        <p>
          L'interface charge ses polices depuis le service Google Fonts. Ce chargement transmet
          votre adresse IP à Google. Si vous préférez l'éviter, un bloqueur de requêtes tierces
          suffit : l'application reste pleinement utilisable, seule la typographie change.
        </p>
      </Article>

      <Article titre="6. Durées de conservation">
        <Liste
          items={[
            "Données de compte et contenu : pendant toute la vie du compte. La suppression depuis l'application les efface immédiatement de nos systèmes actifs, puis des sauvegardes au fil de leur rotation.",
            "Journaux de connexion et données techniques : douze mois.",
            "Journaux d'erreur : quatre-vingt-dix jours.",
            "Données de démonstration : jamais enregistrées sur nos serveurs ; elles vivent dans votre navigateur et disparaissent à la fermeture de l'onglet.",
            "Documents à conserver au titre d'une obligation légale : pendant la durée légale applicable.",
          ]}
        />
      </Article>

      <Article titre="7. Stockage dans votre navigateur">
        <p>
          Le service n'utilise <strong>aucun cookie publicitaire ni de mesure d'audience</strong>.
          Il conserve dans votre navigateur quelques informations strictement nécessaires : votre
          session de connexion, votre préférence de thème clair ou sombre, l'état de la
          démonstration et le refus éventuel de la proposition d'installation.
        </p>
        <p>
          Ces éléments ne servent à aucun suivi et ne requièrent donc pas de bandeau de
          consentement. Vous pouvez les effacer à tout moment depuis les réglages de votre
          navigateur ; vous serez alors déconnecté.
        </p>
      </Article>

      <Article titre="8. Sécurité">
        <Liste
          items={[
            "Chiffrement des échanges entre votre navigateur et nos serveurs.",
            "Mots de passe stockés sous forme d'empreinte, jamais en clair.",
            "Cloisonnement des données par compte, appliqué au niveau de la base et non de l'interface : une requête ne peut pas atteindre les données d'un autre utilisateur.",
            "Accès aux systèmes restreint aux personnes qui en ont besoin.",
          ]}
        />
        <p>
          En cas de violation de données susceptible d'engendrer un risque élevé pour vos droits,
          vous serez informé dans les meilleurs délais, et la CNIL notifiée dans les soixante-douze
          heures.
        </p>
      </Article>

      <Article titre="9. Vos droits">
        <p>Vous disposez des droits suivants :</p>
        <Liste
          items={[
            "accéder à vos données et en obtenir une copie ;",
            "les faire rectifier si elles sont inexactes ;",
            "en demander l'effacement ;",
            "demander la limitation du traitement ;",
            "recevoir vos données dans un format structuré et lisible par machine, ou les faire transmettre à un autre service ;",
            "vous opposer à un traitement fondé sur notre intérêt légitime ;",
            "définir des directives sur le sort de vos données après votre décès.",
          ]}
        />
        <p>
          Ces droits s'exercent en écrivant à {CONTACT_DONNEES.email}. Nous répondons dans un délai
          d'un mois, prolongeable de deux mois si la demande est complexe. Une pièce d'identité peut
          être demandée en cas de doute raisonnable sur l'identité du demandeur.
        </p>
        <p>
          L'export et la suppression du compte sont également accessibles directement depuis
          l'application, sans formalité.
        </p>
      </Article>

      <Article titre="10. Réclamation">
        <p>
          Si notre réponse ne vous satisfait pas, vous pouvez saisir la Commission nationale de
          l'informatique et des libertés : 3 place de Fontenoy, TSA 80715, 75334 Paris Cedex 07 —
          www.cnil.fr.
        </p>
      </Article>

      <Article titre="11. Décisions automatisées">
        <p>
          Le service ne prend aucune décision produisant des effets juridiques à votre égard sur le
          seul fondement d'un traitement automatisé, et ne procède à aucun profilage.
        </p>
      </Article>
    </LegalPage>
  );
}
