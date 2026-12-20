import { Link, useRouterState } from "@tanstack/react-router";
import { Eye, FlaskConical, LogOut, Moon, Sun, MoreHorizontal, Settings2 } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { Logo } from "@/components/brand";
import { InstallPrompt } from "@/components/install-prompt";
import { GardePanne } from "@/components/panne";
import { BoutonRecherche, CommandPalette } from "@/components/command-palette";
import { SelecteurEspace } from "@/components/espace-selecteur";
import { useDroits } from "@/lib/espace";
import { useDeconnexion } from "@/hooks/useDeconnexion";
import { useProfile } from "@/lib/data";
import { isDemo } from "@/lib/demo";
import { useDirect } from "@/lib/direct";
import { NAV, PROFIL, useBarreMobile } from "@/lib/navigation";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { theme, toggle } = useTheme();
  const { data: profile } = useProfile();

  const isActive = (to: string) => pathname === to || pathname.startsWith(to + "/");
  const demo = isDemo();

  const [palette, setPalette] = useState(false);
  const [plus, setPlus] = useState(false);

  const barre = useBarreMobile();
  const { voitFinances, peutModifier, espace } = useDroits();
  // Les finances d'un espace d'équipe sont réservées à ses propriétaires.
  const nav = useMemo(
    () => NAV.filter((i) => voitFinances || i.to !== "/finances"),
    [voitFinances],
  );

  /**
   * On respecte l'ordre choisi par l'utilisateur, pas celui du menu latéral :
   * quelqu'un qui met « Finances » en premier veut son pouce dessus à gauche.
   */
  const { epinglees, autres } = useMemo(
    () => ({
      epinglees: barre.flatMap((to) => nav.filter((i) => i.to === to)),
      autres: nav.filter((i) => !barre.includes(i.to)),
    }),
    [barre, nav],
  );

  /** Le bouton « Plus » s'allume quand on est sur l'une des pages qu'il abrite. */
  const autresActif = autres.some((i) => isActive(i.to)) || isActive(PROFIL.to);

  // ⌘K sur macOS, Ctrl+K ailleurs. Le raccourci vit ici, avec l'état qu'il
  // pilote, plutôt que dans un hook exporté depuis un fichier de composants —
  // ce mélange casse le rafraîchissement à chaud.
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, []);

  const signOut = useDeconnexion();
  useDirect();

  return (
    <div className="relative min-h-screen overflow-x-clip bg-background">
      {/* Nappe lumineuse d'ambiance, fixée derrière le contenu. */}
      <div
        aria-hidden
        className="aurora-field pointer-events-none fixed inset-x-0 bottom-0 h-[26rem] opacity-30"
      />
      {demo && (
        <div className="sticky top-0 z-30 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-terre/15 px-4 py-2 text-center text-xs font-semibold text-terre">
          <span className="inline-flex items-center gap-1.5">
            <FlaskConical className="size-3.5" />
            Mode démonstration — données fictives, rien n'est enregistré
          </span>
          <button onClick={signOut} className="underline underline-offset-2 hover:no-underline">
            Quitter la démo
          </button>
        </div>
      )}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-sidebar px-4 py-6 md:flex">
        <Link to="/tableau-de-bord" className="mb-9 px-2" aria-label="OCRM, tableau de bord">
          <Logo wordmarkClassName="text-sidebar-foreground" />
        </Link>

        <div className="mb-3">
          <SelecteurEspace />
        </div>

        <div className="mb-3">
          <BoutonRecherche onClick={() => setPalette(true)} />
        </div>

        <nav className="flex flex-1 flex-col gap-1.5">
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              // Le code de la page se charge dès le survol : le clic l'ouvre aussitôt.
              preload="intent"
              className={cn(
                "flex items-center gap-3 rounded-full px-4 py-3 text-sm font-semibold transition-all duration-200",
                isActive(item.to)
                  ? "gradient-accent text-primary-foreground glow-accent"
                  : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground",
              )}
            >
              <item.icon className="size-[18px]" />
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="mt-4 space-y-1">
          <div className="mb-2 rounded-2xl bg-sidebar-accent/60 px-4 py-3">
            <p className="truncate text-sm font-semibold text-sidebar-foreground">
              {profile?.first_name || "Bienvenue"} {profile?.last_name}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {profile?.business_name || profile?.email}
            </p>
          </div>
          <Link
            to={PROFIL.to}
            className={cn(
              "flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-sm transition-colors",
              isActive(PROFIL.to)
                ? "bg-sidebar-accent text-sidebar-foreground"
                : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground",
            )}
          >
            <PROFIL.icon className="size-[18px]" />
            {PROFIL.label}
          </Link>
          <button
            onClick={toggle}
            className="flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
          >
            {theme === "dark" ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
            {theme === "dark" ? "Mode clair" : "Mode sombre"}
          </button>
          <button
            onClick={signOut}
            className="flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
          >
            <LogOut className="size-[18px]" />
            {demo ? "Quitter la démo" : "Déconnexion"}
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between bg-background/80 px-4 py-3 backdrop-blur-xl md:hidden">
        <Logo size="sm" wordmarkClassName="text-base" />
        <div className="flex items-center gap-1">
          <BoutonRecherche compact onClick={() => setPalette(true)} />
          <Button asChild variant="ghost" size="icon" aria-label={PROFIL.label}>
            <Link to={PROFIL.to}>
              <PROFIL.icon className="size-4" />
            </Link>
          </Button>
          <Button variant="ghost" size="icon" onClick={toggle} aria-label="Changer de thème">
            {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={signOut}
            aria-label={demo ? "Quitter la démonstration" : "Déconnexion"}
          >
            <LogOut className="size-4" />
          </Button>
        </div>
      </header>

      <main className="relative px-4 pb-32 pt-2 md:ml-64 md:px-10 md:pb-14 md:pt-10">
        <div className="mb-3 md:hidden">
          <SelecteurEspace compact />
        </div>
        {!peutModifier && (
          <div className="mb-4 flex items-center gap-2 rounded-2xl bg-secondary/70 px-4 py-2.5 text-sm text-muted-foreground">
            <Eye className="size-4 shrink-0" />
            <span>
              Lecture seule dans « {espace?.name} » : vous pouvez consulter, pas modifier.
            </span>
          </div>
        )}
        <GardePanne>{children}</GardePanne>
      </main>

      <nav className="fixed inset-x-4 bottom-4 z-20 flex rounded-full bg-popover/95 px-1.5 py-1.5 shadow-2xl backdrop-blur-xl md:hidden">
        {epinglees.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            preload="intent"
            className={cn(
              "flex flex-1 flex-col items-center gap-1 rounded-full py-2 text-[11px] font-semibold transition-colors",
              isActive(item.to) ? "bg-primary/15 text-primary" : "text-muted-foreground",
            )}
          >
            <item.icon className="size-5" />
            {item.short}
          </Link>
        ))}

        <Drawer open={plus} onOpenChange={setPlus}>
          <DrawerTrigger asChild>
            <button
              className={cn(
                "flex flex-1 flex-col items-center gap-1 rounded-full py-2 text-[11px] font-semibold transition-colors",
                autresActif ? "bg-primary/15 text-primary" : "text-muted-foreground",
              )}
            >
              <MoreHorizontal className="size-5" />
              Plus
            </button>
          </DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Aller à</DrawerTitle>
            </DrawerHeader>
            <div className="grid grid-cols-3 gap-2 px-4">
              {[...autres, PROFIL].map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setPlus(false)}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-2xl px-2 py-4 text-xs font-semibold transition-colors",
                    isActive(item.to)
                      ? "bg-primary/15 text-primary"
                      : "bg-muted/50 text-muted-foreground",
                  )}
                >
                  <item.icon className="size-5" />
                  <span className="text-center leading-tight">{item.label}</span>
                </Link>
              ))}
            </div>
            {/* Le réglage se trouve là où le manque se ressent : dans le tiroir
                qu'on ouvre justement parce que la page voulue n'est pas en bas. */}
            <div className="px-4 pb-8 pt-3">
              <Link
                to="/profil"
                hash="barre"
                onClick={() => setPlus(false)}
                className="flex items-center justify-center gap-2 rounded-2xl py-3 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
              >
                <Settings2 className="size-4" />
                Personnaliser la barre
              </Link>
            </div>
          </DrawerContent>
        </Drawer>
      </nav>

      <CommandPalette open={palette} onOpenChange={setPalette} />
      <InstallPrompt />
    </div>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="hero-title text-3xl md:text-4xl">{title}</h1>
        {description ? <p className="mt-1.5 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
