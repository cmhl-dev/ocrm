/**
 * Gabarit commun aux pages légales.
 *
 * Colonne de lecture étroite, hiérarchie sobre : ces textes doivent être
 * lisibles, pas séduisants. Ils sont accessibles sans compte — l'article 6 de
 * la LCEN impose que les mentions le soient pour tout visiteur.
 */
import { Link } from "@tanstack/react-router";
import { ArrowLeft, PencilLine } from "lucide-react";
import type { ReactNode } from "react";

import { LogoMark } from "@/components/brand";
import { A_COMPLETER, CONTACT_DONNEES, DERNIERE_MAJ, champsManquants } from "@/lib/legal";

export function LegalPage({
  titre,
  chapeau,
  children,
}: {
  titre: string;
  chapeau?: string;
  children: ReactNode;
}) {
  const manquants = champsManquants();

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold">
            <ArrowLeft className="size-4" />
            Retour à l'accueil
          </Link>
          <LogoMark className="size-5 text-primary" />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-12">
        <h1 className="font-display text-3xl font-bold tracking-[-0.035em] md:text-4xl">{titre}</h1>
        {chapeau ? <p className="mt-3 text-muted-foreground">{chapeau}</p> : null}
        <p className="mt-2 text-xs text-muted-foreground">Dernière mise à jour : {DERNIERE_MAJ}</p>

        {manquants.length > 0 ? (
          // Encart neutre, visible par les visiteurs : le document existe mais
          // l'exploitant n'a pas rempli son identité dans `src/lib/legal.ts`.
          <div className="mt-8 rounded-2xl border border-border bg-muted/40 p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              <PencilLine className="size-4 shrink-0" />
              Page à compléter
            </p>
            <p className="mt-1.5 text-muted-foreground">
              L'exploitant de ce serveur n'a pas encore renseigné toutes ses informations.
              {CONTACT_DONNEES.email === A_COMPLETER
                ? ""
                : ` Pour toute demande, écrivez à ${CONTACT_DONNEES.email}.`}
            </p>
          </div>
        ) : null}

        <div className="mt-10 space-y-9">{children}</div>

        <p className="mt-14 border-t border-border pt-6 text-xs text-muted-foreground">
          Ce document est un modèle fourni avec le logiciel. Il ne remplace pas l'avis d'un
          professionnel du droit, qui reste recommandé avant toute mise en ligne.
        </p>
      </main>
    </div>
  );
}

/** Une section numérotée du document. */
export function Article({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-xl font-bold tracking-[-0.02em]">{titre}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

/** Liste à puces, au rythme du reste du texte. */
export function Liste({ items }: { items: ReactNode[] }) {
  return (
    <ul className="ml-5 list-disc space-y-1.5">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

/** Paire terme / valeur, pour les blocs d'identité. */
export function Champs({ lignes }: { lignes: [string, string][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-1.5 sm:grid-cols-[max-content_1fr]">
      {lignes.map(([terme, valeur]) => (
        <div key={terme} className="contents">
          <dt className="font-medium text-foreground">{terme}</dt>
          <dd>{valeur}</dd>
        </div>
      ))}
    </dl>
  );
}
