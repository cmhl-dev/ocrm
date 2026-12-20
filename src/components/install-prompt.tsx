import { Download, Share, X } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { LogoTile } from "@/components/brand";
import {
  DISMISS_KEY,
  isIosSafari,
  isStandalone,
  recentlyDismissed,
  usePwaInstall,
} from "@/lib/pwa-install";

/**
 * Invitation à installer l'app sur l'écran d'accueil.
 * Android/Chromium : bouton natif via `beforeinstallprompt`.
 * iOS : mode d'emploi « Partager → Sur l'écran d'accueil », faute d'API.
 */
export function InstallPrompt() {
  const { canInstall, installed, promptInstall } = usePwaInstall();
  const [iosHint, setIosHint] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [blocked, setBlocked] = useState(true);

  useEffect(() => {
    setBlocked(isStandalone() || recentlyDismissed());
    if (isStandalone() || recentlyDismissed() || !isIosSafari()) return;
    // iOS ne déclenche jamais beforeinstallprompt : on propose la marche à suivre.
    const timer = setTimeout(() => setIosHint(true), 2500);
    return () => clearTimeout(timer);
  }, []);

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* stockage indisponible : on masque simplement pour cette session */
    }
  }

  const visible = !blocked && !dismissed && !installed && (canInstall || iosHint);
  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Installer OCRM"
      className="fixed inset-x-3 bottom-[calc(6.25rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md md:bottom-6 md:left-auto md:right-6 md:inset-x-auto"
    >
      <div className="card-soft surface-lift flex items-start gap-3 p-4">
        <LogoTile size="sm" className="shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Installer OCRM</p>
          {/* La connexion est annoncée d'emblée : l'application s'ouvre en
              plein écran, donc sans barre d'adresse pour expliquer une coupure
              réseau. Mieux vaut le dire avant l'installation qu'être découvert
              dans le métro. */}
          <p className="mt-0.5 text-xs text-muted-foreground">
            {canInstall ? (
              "Ajoutez l'app à votre écran d'accueil : ouverture instantanée, en plein écran, sans barre de navigateur. Une connexion internet reste nécessaire."
            ) : (
              <>
                Touchez <Share className="inline size-3.5 align-[-2px]" /> puis « Sur l'écran
                d'accueil » pour ouvrir l'app en plein écran. Une connexion internet reste
                nécessaire.
              </>
            )}
          </p>
          {canInstall && (
            <Button size="sm" className="mt-3" onClick={() => void promptInstall()}>
              <Download className="size-4" />
              Installer
            </Button>
          )}
        </div>
        <button
          onClick={dismiss}
          aria-label="Masquer la proposition d'installation"
          className="-mr-1 -mt-1 shrink-0 rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
