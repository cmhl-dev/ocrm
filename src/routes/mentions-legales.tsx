import { createFileRoute, Link } from "@tanstack/react-router";

import { Article, Champs, LegalPage } from "@/components/legal-page";
import { EDITEUR, HEBERGEUR, SERVICE, adresseEditeur } from "@/lib/legal";

export const Route = createFileRoute("/mentions-legales")({
  head: () => ({
    meta: [
      { title: `Mentions légales — ${SERVICE.nom}` },
      { name: "description", content: `Éditeur, hébergeur et responsabilités de ${SERVICE.nom}.` },
      // Ces pages n'ont aucun intérêt dans les résultats de recherche.
      { name: "robots", content: "noindex, follow" },
    ],
  }),
  component: MentionsLegales,
});

function MentionsLegales() {
  const identite: [string, string][] = [
    ["Dénomination", EDITEUR.denomination],
    ["Forme juridique", EDITEUR.formeJuridique],
    ...(EDITEUR.capital ? ([["Capital social", EDITEUR.capital]] as [string, string][]) : []),
    ["Représentant légal", EDITEUR.representant],
    ["Siège", adresseEditeur()],
    ["SIRET", EDITEUR.siret],
    ...(EDITEUR.rcs ? ([["RCS", EDITEUR.rcs]] as [string, string][]) : []),
    ...(EDITEUR.tva ? ([["TVA intracommunautaire", EDITEUR.tva]] as [string, string][]) : []),
    ["Courriel", EDITEUR.email],
    ...(EDITEUR.telephone ? ([["Téléphone", EDITEUR.telephone]] as [string, string][]) : []),
    ["Directeur de la publication", EDITEUR.directeurPublication],
  ];

  return (
    <LegalPage
      titre="Mentions légales"
      chapeau={`Informations relatives à l'éditeur et à l'hébergeur du service ${SERVICE.nom}, publiées en application de l'article 6 de la loi pour la confiance dans l'économie numérique.`}
    >
      <Article titre="1. Éditeur du service">
        <p>Ce site et le service {SERVICE.nom} qu'il propose sont édités par :</p>
        <Champs lignes={identite} />
      </Article>

      <Article titre="2. Hébergement">
        <p>L'application et ses pages sont hébergées par :</p>
        <Champs
          lignes={[
            ["Hébergeur", HEBERGEUR.nom],
            ["Adresse", HEBERGEUR.adresse],
            ["Site", HEBERGEUR.site],
          ]}
        />
        <p>
          Les données saisies dans l'application sont conservées dans une base SQLite, sur ce même
          serveur. Le détail des prestataires techniques figure dans la{" "}
          <Link to="/confidentialite" className="text-primary underline underline-offset-2">
            politique de confidentialité
          </Link>
          .
        </p>
      </Article>

      <Article titre="3. Propriété intellectuelle">
        <p>
          Le logiciel {SERVICE.nom} est distribué sous licence libre MIT : chacun peut l'utiliser,
          le modifier et le redistribuer, à condition d'en conserver la mention de licence. Les
          contenus propres à l'éditeur de ce site (nom commercial, logo, textes) restent protégés
          par le droit de la propriété intellectuelle.
        </p>
        <p>
          Cette licence ne porte pas sur les données saisies par les utilisateurs, qui leur
          appartiennent et dont le sort est régi par les{" "}
          <Link to="/conditions-generales" className="text-primary underline underline-offset-2">
            conditions générales d'utilisation
          </Link>
          .
        </p>
      </Article>

      <Article titre="4. Liens vers des sites tiers">
        <p>
          Le service peut renvoyer vers des sites qu'il n'édite pas. L'éditeur n'exerce aucun
          contrôle sur leur contenu et décline toute responsabilité à leur égard.
        </p>
      </Article>

      <Article titre="5. Signalement d'un contenu illicite">
        <p>
          Tout contenu manifestement illicite peut être signalé à l'adresse {EDITEUR.email}. Le
          signalement gagne à préciser la page concernée, la nature du contenu et les motifs pour
          lesquels il devrait être retiré.
        </p>
      </Article>

      <Article titre="6. Données personnelles">
        <p>
          Le traitement des données personnelles est décrit dans la{" "}
          <Link to="/confidentialite" className="text-primary underline underline-offset-2">
            politique de confidentialité
          </Link>
          . Les conditions dans lesquelles l'éditeur traite les données des clients de ses
          utilisateurs font l'objet d'un{" "}
          <Link to="/sous-traitance" className="text-primary underline underline-offset-2">
            accord de sous-traitance
          </Link>
          .
        </p>
      </Article>
    </LegalPage>
  );
}
