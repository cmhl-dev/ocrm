import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  FileDown,
  FileUp,
  KeyRound,
  LogOut,
  Minus,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Share,
  TriangleAlert,
} from "lucide-react";

import { AgentsIA } from "@/components/agents-ia";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { useDeconnexion } from "@/hooks/useDeconnexion";
import { api } from "@/lib/api";
import { useDroits } from "@/lib/espace";
import {
  exporterDonnees,
  useImporterDonnees,
  useProfile,
  useSupprimerCompte,
  useUpdateProfile,
} from "@/lib/data";
import { isDemo, quitterDemo } from "@/lib/demo";
import { demarrageMasque, masquerDemarrage } from "@/lib/demarrage";
import {
  BARRE_DEFAUT,
  BARRE_MAX,
  BARRE_MIN,
  NAV,
  modifierBarre,
  reinitialiserBarre,
  useBarreMobile,
  type Destination,
} from "@/lib/navigation";
import { usePwaInstall } from "@/lib/pwa-install";
import { cn } from "@/lib/utils";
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
import { notifySuccess, notifyError } from "@/lib/notify";

export const Route = createFileRoute("/_authenticated/profil")({
  head: () => ({
    meta: [
      { title: "Mon profil — OCRM" },
      {
        name: "description",
        content: "Gérez vos informations personnelles et celles de votre activité.",
      },
      { property: "og:title", content: "Mon profil — OCRM" },
      { property: "og:description", content: "Vos informations d'indépendant." },
    ],
  }),
  component: ProfilPage,
});

function ProfilPage() {
  const { user } = useAuth();
  const signOut = useDeconnexion();
  const { data: profile, isLoading } = useProfile();
  const update = useUpdateProfile();
  const { canInstall, installed, iosSafari, promptInstall } = usePwaInstall();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [business, setBusiness] = useState("");

  // Dernières valeurs reçues du serveur : une mise à jour en direct ne remplace
  // que les champs qu'on n'est pas en train de modifier.
  const recu = useRef({ prenom: "", nom: "", activite: "" });
  useEffect(() => {
    if (!profile) return;
    const avant = recu.current;
    const neuf = {
      prenom: profile.first_name ?? "",
      nom: profile.last_name ?? "",
      activite: profile.business_name ?? "",
    };
    recu.current = neuf;
    setFirstName((v) => (v === avant.prenom ? neuf.prenom : v));
    setLastName((v) => (v === avant.nom ? neuf.nom : v));
    setBusiness((v) => (v === avant.activite ? neuf.activite : v));
  }, [profile]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await update.mutateAsync({
        first_name: firstName,
        last_name: lastName,
        business_name: business,
      });
      notifySuccess("Profil mis à jour");
    } catch (err) {
      notifyError("Mise à jour impossible", { description: (err as Error).message });
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Mon profil"
        description="Vos informations personnelles et votre activité."
      />

      {isLoading ? (
        <Skeleton className="h-80 rounded-xl" />
      ) : (
        <form onSubmit={submit} className="card-soft space-y-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="p-first">Prénom</Label>
              <Input
                id="p-first"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="p-last">Nom</Label>
              <Input id="p-last" value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-business">Nom de l'activité</Label>
            <Input
              id="p-business"
              value={business}
              onChange={(e) => setBusiness(e.target.value)}
              placeholder="Studio Léa, Consulting Martin..."
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-email">Adresse e-mail</Label>
            <Input id="p-email" value={user?.email ?? ""} disabled />
            <p className="text-xs text-muted-foreground">
              L'adresse e-mail de connexion ne peut pas être modifiée ici.
            </p>
          </div>
          <div className="flex flex-wrap justify-between gap-2 pt-2">
            <Button type="button" variant="outline" onClick={signOut}>
              <LogOut className="size-4" /> Se déconnecter
            </Button>
            <Button type="submit" disabled={update.isPending}>
              Enregistrer
            </Button>
          </div>
        </form>
      )}

      <section className="card-soft mt-4 flex flex-wrap items-start justify-between gap-4 p-5">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">Application mobile</h2>
          <p className="mt-1 max-w-md text-xs text-muted-foreground">
            {installed ? (
              "OCRM est déjà installée sur cet appareil."
            ) : canInstall ? (
              "Installez OCRM sur votre écran d'accueil : ouverture instantanée, en plein écran, sans barre de navigateur."
            ) : iosSafari ? (
              <>
                Touchez <Share className="inline size-3.5 align-[-2px]" /> dans Safari puis « Sur
                l'écran d'accueil » pour installer l'app.
              </>
            ) : (
              "L'installation n'est pas proposée par ce navigateur. Ouvrez le site publié depuis Chrome sur Android pour ajouter l'app à votre écran d'accueil."
            )}
          </p>
        </div>
        {installed ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Check className="size-4" /> Installée
          </span>
        ) : (
          <Button
            type="button"
            onClick={() => void promptInstall()}
            disabled={!canInstall}
            className="shrink-0"
          >
            <Download className="size-4" /> Installer l'app
          </Button>
        )}
      </section>

      <BarreNavigation />
      <GuideDemarrage />
      {!isDemo() && <MotDePasse />}
      {!isDemo() && <AgentsIA />}
      <VosDonnees />
    </div>
  );
}

/**
 * Choix des raccourcis de la barre du bas.
 *
 * Deux gestes seulement : épingler / retirer, et monter / descendre. Pas de
 * glisser-déposer — il se pilote mal au clavier, et sur une liste de sept
 * lignes deux flèches font le même travail sans rien exclure.
 */
function BarreNavigation() {
  const barre = useBarreMobile();

  const epinglees = barre.flatMap((to) => NAV.filter((i) => i.to === to));
  const autres = NAV.filter((i) => !barre.includes(i.to));

  const parDefaut =
    barre.length === BARRE_DEFAUT.length && barre.every((to, i) => to === BARRE_DEFAUT[i]);

  // Ces trois gestes se décrivent par la page visée, jamais par sa position :
  // un index calculé au rendu précédent désignerait la mauvaise ligne dès que
  // deux appuis se suivent de près.
  const deplacer = (to: string, delta: number) =>
    modifierBarre((courant) => {
      const index = courant.indexOf(to);
      const cible = index + delta;
      if (index < 0 || cible < 0 || cible >= courant.length) return courant;
      const suivant = [...courant];
      const [item] = suivant.splice(index, 1);
      suivant.splice(cible, 0, item!);
      return suivant;
    });

  const epingler = (to: string) =>
    modifierBarre((courant) =>
      courant.includes(to) || courant.length >= BARRE_MAX ? courant : [...courant, to],
    );

  const retirer = (to: string) =>
    modifierBarre((courant) =>
      courant.length <= BARRE_MIN ? courant : courant.filter((c) => c !== to),
    );

  return (
    <section id="barre" className="card-soft mt-4 scroll-mt-20 p-5">
      <h2 className="font-semibold">Barre de navigation</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Les raccourcis affichés en bas de l'écran sur téléphone. Choisissez de {BARRE_MIN} à{" "}
        {BARRE_MAX} pages ; les autres restent à portée derrière « Plus ».
      </p>

      <Apercu epinglees={epinglees} />

      <ul className="mt-5 space-y-1.5">
        {epinglees.map((item, index) => (
          <li
            key={item.to}
            className="flex items-center gap-2 rounded-2xl bg-muted/50 py-1.5 pl-3 pr-1.5"
          >
            <item.icon className="size-[18px] shrink-0 text-primary" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.label}</span>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              disabled={index === 0}
              onClick={() => deplacer(item.to, -1)}
              aria-label={`Monter ${item.label}`}
            >
              <ArrowUp className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              disabled={index === epinglees.length - 1}
              onClick={() => deplacer(item.to, 1)}
              aria-label={`Descendre ${item.label}`}
            >
              <ArrowDown className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              disabled={barre.length <= BARRE_MIN}
              onClick={() => retirer(item.to)}
              aria-label={`Retirer ${item.label} de la barre`}
            >
              <Minus className="size-4" />
            </Button>
          </li>
        ))}
      </ul>

      {autres.length > 0 && (
        <>
          <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Derrière « Plus »
          </p>
          <ul className="mt-2 space-y-1.5">
            {autres.map((item) => (
              <li key={item.to} className="flex items-center gap-2 py-1.5 pl-3 pr-1.5">
                <item.icon className="size-[18px] shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
                  {item.label}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  disabled={barre.length >= BARRE_MAX}
                  onClick={() => epingler(item.to)}
                  aria-label={`Épingler ${item.label} dans la barre`}
                >
                  <Plus className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p className="text-xs text-muted-foreground">
          {barre.length >= BARRE_MAX
            ? `Maximum atteint : retirez une page pour en épingler une autre.`
            : `Réglage propre à cet appareil.`}
        </p>
        <Button variant="ghost" size="sm" disabled={parDefaut} onClick={reinitialiserBarre}>
          <RotateCcw className="size-4" /> Réinitialiser
        </Button>
      </div>
    </section>
  );
}

/** La barre telle qu'elle apparaîtra, pour juger sans sortir son téléphone. */
function Apercu({ epinglees }: { epinglees: Destination[] }) {
  return (
    <div className="mt-4 rounded-3xl bg-muted/40 p-3">
      <div
        aria-hidden
        className="mx-auto flex max-w-sm rounded-full bg-popover px-1.5 py-1.5 shadow-lg"
      >
        {epinglees.map((item, index) => (
          <span
            key={item.to}
            className={cn(
              "flex flex-1 flex-col items-center gap-1 rounded-full py-2 text-[11px] font-semibold",
              index === 0 ? "bg-primary/15 text-primary" : "text-muted-foreground",
            )}
          >
            <item.icon className="size-5" />
            {item.short}
          </span>
        ))}
        <span className="flex flex-1 flex-col items-center gap-1 rounded-full py-2 text-[11px] font-semibold text-muted-foreground">
          <MoreHorizontal className="size-5" />
          Plus
        </span>
      </div>
      <p className="mt-2 text-center text-xs text-muted-foreground">Aperçu</p>
    </div>
  );
}

/** Permet de rouvrir le guide de démarrage après l'avoir masqué. */
function GuideDemarrage() {
  const [masque, setMasque] = useState(demarrageMasque);

  // Rien à proposer tant qu'il n'a pas été masqué : le guide se referme seul
  // une fois terminé, et un réglage pour quelque chose d'invisible intrigue
  // plus qu'il ne sert.
  if (!masque) return null;

  return (
    <section className="card-soft mt-4 flex flex-wrap items-center justify-between gap-4 p-5">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Guide de démarrage</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Vous l'avez masqué. Il réapparaîtra sur le tableau de bord tant qu'il reste des étapes.
        </p>
      </div>
      <Button
        variant="outline"
        onClick={() => {
          masquerDemarrage(false);
          setMasque(false);
          notifySuccess("Guide réaffiché");
        }}
      >
        Réafficher
      </Button>
    </section>
  );
}

/**
 * Portabilité et effacement.
 *
 * Ces deux gestes sont annoncés dans les conditions d'utilisation et dans la
 * politique de confidentialité : ils doivent exister dans l'application, et pas
 * seulement par courrier.
 */
function MotDePasse() {
  const qc = useQueryClient();
  const [actuel, setActuel] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (nouveau.length < 8) {
      notifyError("Mot de passe trop court", { description: "8 caractères minimum." });
      return;
    }
    setBusy(true);
    try {
      const { jetons_revoques: jetons = 0 } = await api<{ jetons_revoques?: number }>(
        "/auth/password",
        { body: { current_password: actuel, password: nouveau } },
      );
      setActuel("");
      setNouveau("");
      // Les jetons d'agent IA sont révoqués avec les sessions : la liste doit le refléter.
      void qc.invalidateQueries({ queryKey: ["api-tokens"] });
      notifySuccess("Mot de passe modifié", {
        description:
          jetons > 0
            ? `Vos autres appareils ont été déconnectés et ${jetons} jeton${jetons > 1 ? "s" : ""} d'agent IA révoqué${jetons > 1 ? "s" : ""} : recréez-les si besoin.`
            : "Vos autres appareils ont été déconnectés.",
      });
    } catch (err) {
      notifyError("Modification impossible", { description: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card-soft mt-4 p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <KeyRound className="size-4" /> Mot de passe
      </h2>
      <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div className="space-y-2">
          <Label htmlFor="pw-current">Mot de passe actuel</Label>
          <Input
            id="pw-current"
            type="password"
            required
            autoComplete="current-password"
            value={actuel}
            onChange={(e) => setActuel(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pw-new">Nouveau mot de passe</Label>
          <Input
            id="pw-new"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={nouveau}
            onChange={(e) => setNouveau(e.target.value)}
          />
        </div>
        <Button type="submit" variant="outline" disabled={busy}>
          {busy ? "Enregistrement…" : "Modifier"}
        </Button>
      </form>
    </section>
  );
}

function VosDonnees() {
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const supprimer = useSupprimerCompte();
  const importer = useImporterDonnees();
  const fichier = useRef<HTMLInputElement>(null);
  const { espace, voitFinances, peutModifier } = useDroits();
  const [exportEnCours, setExportEnCours] = useState(false);
  const [demandeSuppression, setDemandeSuppression] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [motDePasse, setMotDePasse] = useState("");

  const demo = isDemo();
  const MOT = "SUPPRIMER";

  async function telecharger() {
    setExportEnCours(true);
    try {
      const donnees = await exporterDonnees();
      const blob = new Blob([JSON.stringify(donnees, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const lien = document.createElement("a");
      lien.href = url;
      lien.download = `ocrm-${new Date().toISOString().slice(0, 10)}.json`;
      lien.click();
      // Le navigateur garde l'objet en mémoire tant qu'on ne le révoque pas.
      URL.revokeObjectURL(url);
      notifySuccess("Export téléchargé");
    } catch (err) {
      notifyError("Export impossible", { description: (err as Error).message });
    } finally {
      setExportEnCours(false);
    }
  }

  async function importerFichier(file: File) {
    try {
      const donnees = JSON.parse(await file.text()) as Record<string, unknown>;
      const { imported } = await importer.mutateAsync(donnees);
      const total = Object.values(imported).reduce((a, b) => a + b, 0);
      notifySuccess("Import terminé", { description: `${total} élément(s) ajouté(s).` });
    } catch (err) {
      notifyError("Import impossible", {
        description:
          err instanceof SyntaxError ? "Fichier JSON illisible." : (err as Error).message,
      });
    } finally {
      if (fichier.current) fichier.current.value = "";
    }
  }

  async function confirmerSuppression() {
    try {
      await supprimer.mutateAsync(motDePasse);
      if (demo) {
        quitterDemo();
        return;
      }
      // Le compte n'existe plus : on oublie la session et tout ce qu'il avait chargé.
      // Le serveur a déjà fermé la session : il n'y a plus rien à lui demander.
      await signOut({ local: true });
      notifySuccess("Compte supprimé");
      navigate({ to: "/", replace: true });
    } catch (err) {
      notifyError("Suppression impossible", { description: (err as Error).message });
    }
  }

  return (
    <section className="card-soft mt-4 p-5">
      <h2 className="font-semibold">Vos données</h2>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Exporter mes données</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Un fichier JSON contenant votre profil et les contacts, rendez-vous, tâches, projets et
            opérations de l'espace « {espace?.name} »
            {voitFinances ? "" : " (sans les finances, réservées aux propriétaires)"}. Format
            lisible par machine, réutilisable ailleurs.
          </p>
        </div>
        <Button variant="outline" onClick={() => void telecharger()} disabled={exportEnCours}>
          <FileDown className="size-4" />
          {exportEnCours ? "Préparation…" : "Exporter"}
        </Button>
      </div>

      {!demo && peutModifier && (
        <div className="mt-6 flex flex-wrap items-start justify-between gap-4 border-t border-border pt-5">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Importer des données</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Un fichier JSON produit par « Exporter » (ici ou sur l'ancienne version en ligne). Les
              fiches sont ajoutées à l'espace « {espace?.name} », rien n'est écrasé.
            </p>
          </div>
          <input
            ref={fichier}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importerFichier(f);
            }}
          />
          <Button
            variant="outline"
            onClick={() => fichier.current?.click()}
            disabled={importer.isPending}
          >
            <FileUp className="size-4" />
            {importer.isPending ? "Import…" : "Importer"}
          </Button>
        </div>
      )}

      <div className="mt-6 border-t border-border pt-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-destructive">Supprimer mon compte</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {demo
                ? "En démonstration, il n'y a rien à effacer : les données vivent dans cet onglet et disparaissent en quittant."
                : "Efface définitivement votre compte et tout ce qu'il contient. Cette action est irréversible — pensez à exporter avant."}
            </p>
          </div>
          <Button
            variant="outline"
            className="border-destructive/40 text-destructive hover:bg-destructive/10"
            onClick={() => {
              setConfirmation("");
              setMotDePasse("");
              setDemandeSuppression(true);
            }}
          >
            <TriangleAlert className="size-4" />
            Supprimer
          </Button>
        </div>
      </div>

      <AlertDialog open={demandeSuppression} onOpenChange={setDemandeSuppression}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer définitivement votre compte ?</AlertDialogTitle>
            <AlertDialogDescription>
              {demo
                ? "Vous allez quitter la démonstration. Les données fictives seront effacées de cet onglet."
                : "Votre profil, vos contacts, rendez-vous, tâches, projets et opérations seront effacés immédiatement. Rien ne pourra être récupéré."}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {demo ? null : (
            <div className="space-y-1.5">
              {/* Une saisie plutôt qu'un simple bouton : sur une action sans
                  retour possible, il faut un geste qu'on ne fait pas par
                  inadvertance. */}
              <Label htmlFor="confirmation">
                Tapez <span className="font-semibold">{MOT}</span> pour confirmer
              </Label>
              <Input
                id="confirmation"
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
                autoComplete="off"
              />
              <Label htmlFor="confirmation-mdp" className="pt-2">
                Votre mot de passe
              </Label>
              <Input
                id="confirmation-mdp"
                type="password"
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
                autoComplete="current-password"
              />
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              disabled={(!demo && (confirmation !== MOT || !motDePasse)) || supprimer.isPending}
              onClick={(e) => {
                // Le dialogue se referme au clic : on l'en empêche tant que la
                // suppression n'a pas abouti, pour que l'erreur reste visible.
                e.preventDefault();
                void confirmerSuppression();
              }}
            >
              {supprimer.isPending ? "Suppression…" : "Supprimer définitivement"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
