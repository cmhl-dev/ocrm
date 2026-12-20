import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { LogoTile } from "../components/brand";
import { ThemeProvider } from "../lib/theme";
import { AuthProvider } from "../hooks/useAuth";
import { Toaster } from "../components/ui/sonner";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <LogoTile size="lg" className="mx-auto mb-8" />
        <h1 className="stat-value-lg text-foreground">404</h1>
        <h2 className="mt-5 text-xl font-semibold text-foreground">Cette page n'existe pas</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Le lien est peut-être erroné, ou la page a été déplacée.
        </p>
        <div className="mt-7">
          <Link
            to="/"
            className="gradient-accent glow-accent inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-semibold text-primary-foreground transition-all hover:brightness-110 active:scale-[0.97]"
          >
            Revenir à l'accueil
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <LogoTile size="lg" className="mx-auto mb-8" />
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Cette page n'a pas pu se charger
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Un incident est survenu de notre côté. Réessayez, ou revenez à l'accueil.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-2.5">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="gradient-accent inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-semibold text-primary-foreground transition-all hover:brightness-110 active:scale-[0.97]"
          >
            Réessayer
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-full bg-secondary/70 px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
          >
            Revenir à l'accueil
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "OCRM — le pilotage des indépendants" },
      {
        name: "description",
        content:
          "OCRM réunit agenda, contacts et tâches dans un espace unique pour freelances et auto-entrepreneurs.",
      },
      { name: "theme-color", content: "#0a0918" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "OCRM" },
      { name: "application-name", content: "OCRM" },
      { property: "og:title", content: "OCRM — le pilotage des indépendants" },
      {
        property: "og:description",
        content:
          "OCRM réunit agenda, contacts et tâches dans un espace unique pour freelances et auto-entrepreneurs.",
      },
      { property: "og:type", content: "website" },
      { property: "og:locale", content: "fr_FR" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "OCRM — le pilotage des indépendants" },
      {
        name: "twitter:description",
        content:
          "OCRM réunit agenda, contacts et tâches dans un espace unique pour freelances et auto-entrepreneurs.",
      },
      { property: "og:image", content: "/icon-512.png" },
      { name: "twitter:image", content: "/icon-512.png" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png", sizes: "180x180" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&family=Inter:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

const THEME_INIT_SCRIPT = `
  (function () {
    const stored = localStorage.getItem('ocrm-theme');
    const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = stored || (systemDark ? 'dark' : 'light');
    if (theme === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  })()
`;

function RootShell({ children }: { children: ReactNode }) {
  // Nonce de la politique de contenu : sans lui, le navigateur refuserait le
  // script de thème ci-dessous. (Le framework le pose lui-même sur ses propres
  // scripts et le transmet au navigateur par une balise <meta>.)
  const nonce = useRouter().options.ssr?.nonce;
  return (
    // Le script de thème ajoute la classe `dark` à <html> avant que React ne
    // prenne la main, pour éviter un flash clair : l'écart est voulu. Ne
    // concerne que les attributs de cet élément, pas ses enfants.
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
          <Outlet />
          <Toaster position="top-right" />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
