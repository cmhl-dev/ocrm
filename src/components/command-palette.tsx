/**
 * Palette de commandes — tout chercher, tout créer, depuis n'importe où.
 *
 * Elle supprime le détour le plus fréquent de l'application : pour ajouter une
 * tâche, il fallait rejoindre la page Tâches puis cliquer sur « Nouvelle
 * tâche ». Ici, deux touches et un mot.
 *
 * Les dialogues de création sont montés au niveau de la coquille, pas dans les
 * pages : c'est ce qui permet de créer sans naviguer. Sans ça, la palette ne
 * ferait que déplacer le détour.
 */
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import {
  CalendarDays,
  CalendarPlus,
  CheckSquare,
  FolderKanban,
  FolderPlus,
  Gauge,
  LayoutDashboard,
  ListTodo,
  Search,
  User,
  UserPlus,
  Users,
  Wallet,
  WalletCards,
} from "lucide-react";

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { ContactDialog } from "@/components/contact-dialog";
import { EventDialog } from "@/components/event-dialog";
import { ProjectDialog } from "@/components/project-dialog";
import { TaskDialog } from "@/components/task-dialog";
import { TransactionDialog } from "@/components/transaction-dialog";
import { useContacts, useEvents, useProjects, useTasks } from "@/lib/data";
import { useDroits } from "@/lib/espace";
import { projectStatusMeta } from "@/lib/projets";
import { chercheur } from "@/lib/recherche";
import { contactName, statusMeta, type EventRow, type Task } from "@/lib/solo";

/** Les pages atteignables, dans l'ordre de la navigation principale. */
const PAGES = [
  { to: "/tableau-de-bord", label: "Tableau de bord", icon: LayoutDashboard },
  { to: "/projets", label: "Projets", icon: FolderKanban },
  { to: "/agenda", label: "Agenda", icon: CalendarDays },
  { to: "/contacts", label: "Contacts", icon: Users },
  { to: "/taches", label: "Tâches", icon: CheckSquare },
  { to: "/plan-de-charge", label: "Plan de charge", icon: Gauge },
  { to: "/finances", label: "Finances", icon: Wallet },
  { to: "/profil", label: "Mon profil", icon: User },
] as const;

type Creation = "tache" | "contact" | "rdv" | "operation" | "projet" | null;

/** Raccourcis à une touche, hors saisie : ceux qu'affiche la palette. */
const RACCOURCIS: Record<string, Creation> = {
  t: "tache",
  r: "rdv",
  c: "contact",
  p: "projet",
};

/** Résultats affichés par type : quelques-uns à l'ouverture, plus en cherchant. */
const APERCU = 5;
const RESULTATS = 12;

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const navigate = useNavigate();
  const [creation, setCreation] = useState<Creation>(null);
  // Un lecteur ne crée rien ; seuls les propriétaires touchent aux finances.
  const { peutModifier, voitFinances } = useDroits();

  const [saisie, setSaisie] = useState("");
  // Une tâche ou un rendez-vous trouvé s'ouvre sur place, sans changer de page.
  // La fiche reste en mémoire pendant que son dialogue se ferme, sans quoi il
  // afficherait un instant « Nouvelle tâche ».
  const [tache, setTache] = useState<Task | null>(null);
  const [rdv, setRdv] = useState<EventRow | null>(null);
  const [ouverte, setOuverte] = useState<"tache" | "rdv" | null>(null);

  useEffect(() => {
    if (!open) setSaisie("");
  }, [open]);

  useEffect(() => {
    if (!peutModifier) return;
    const surTouche = (e: KeyboardEvent) => {
      const quoi = RACCOURCIS[e.key];
      if (!quoi || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.defaultPrevented) return;
      // Jamais pendant une saisie, ni quand un dialogue, un menu ou une liste
      // (qui se parcourent au clavier) a la main.
      const cible = e.target as HTMLElement | null;
      if (cible?.closest?.("input, textarea, select, [contenteditable], [role=combobox]")) return;
      if (document.querySelector("[role=dialog], [role=alertdialog], [role=menu], [role=listbox]"))
        return;
      e.preventDefault();
      setCreation(quoi);
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [peutModifier]);

  // Les listes sont déjà en cache : la palette ne déclenche aucune requête.
  const { data: contacts = [] } = useContacts();
  const { data: projets = [] } = useProjects();
  const { data: taches = [] } = useTasks();
  const { data: evenements = [] } = useEvents();

  /**
   * On cherche dans **toutes** les fiches, puis on plafonne l'affichage : des
   * centaines de lignes seraient illisibles et lentes à dessiner.
   */
  const resultats = useMemo(() => {
    if (!open) return { contacts: [], projets: [], taches: [], evenements: [] };
    const trouve = chercheur(saisie);
    const max = saisie.trim() ? RESULTATS : APERCU;
    const maintenant = new Date().toISOString();
    const aVenir = (e: EventRow) => e.ends_at >= maintenant;
    return {
      contacts: contacts
        .filter((c) => trouve([contactName(c), c.company, c.email, c.phone]))
        .slice(0, max),
      projets: projets.filter((p) => trouve([p.name])).slice(0, max),
      // Les tâches terminées encombrent sans servir : on cherche ce qui reste.
      taches: taches.filter((t) => t.status !== "terminee" && trouve([t.title])).slice(0, max),
      // À venir d'abord, du plus proche au plus lointain ; puis les passés récents.
      evenements: evenements
        .filter((e) => trouve([e.title, e.location]))
        .sort((a, b) =>
          aVenir(a) !== aVenir(b)
            ? Number(aVenir(b)) - Number(aVenir(a))
            : aVenir(a)
              ? a.starts_at.localeCompare(b.starts_at)
              : b.starts_at.localeCompare(a.starts_at),
        )
        .slice(0, max),
    };
  }, [open, saisie, contacts, projets, taches, evenements]);

  const aller = (to: string, params?: Record<string, string>) => {
    onOpenChange(false);
    void navigate(params ? { to, params } : { to });
  };

  // On laisse la palette se fermer avant d'ouvrir le dialogue : deux couches
  // modales simultanées se disputent le focus.
  const ensuite = (ouvrir: () => void) => {
    onOpenChange(false);
    setTimeout(ouvrir, 120);
  };
  const creer = (quoi: Creation) => ensuite(() => setCreation(quoi));

  return (
    <>
      <CommandDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Rechercher et créer"
        description="Cherchez un contact, un projet, une tâche, ou créez directement."
      >
        <CommandInput placeholder="Rechercher ou créer…" value={saisie} onValueChange={setSaisie} />
        <CommandList>
          <CommandEmpty>Aucun résultat.</CommandEmpty>

          {peutModifier && (
            <CommandGroup heading="Créer">
              <CommandItem value="nouvelle tâche créer" onSelect={() => creer("tache")}>
                <ListTodo className="mr-2 size-4" />
                Nouvelle tâche
                <CommandShortcut>T</CommandShortcut>
              </CommandItem>
              <CommandItem value="nouveau rendez-vous créer agenda" onSelect={() => creer("rdv")}>
                <CalendarPlus className="mr-2 size-4" />
                Nouveau rendez-vous
                <CommandShortcut>R</CommandShortcut>
              </CommandItem>
              <CommandItem value="nouveau contact créer client" onSelect={() => creer("contact")}>
                <UserPlus className="mr-2 size-4" />
                Nouveau contact
                <CommandShortcut>C</CommandShortcut>
              </CommandItem>
              <CommandItem value="nouveau projet créer" onSelect={() => creer("projet")}>
                <FolderPlus className="mr-2 size-4" />
                Nouveau projet
                <CommandShortcut>P</CommandShortcut>
              </CommandItem>
              {voitFinances && (
                <CommandItem
                  value="nouvelle opération créer finance encaissement dépense"
                  onSelect={() => creer("operation")}
                >
                  <WalletCards className="mr-2 size-4" />
                  Nouvelle opération
                </CommandItem>
              )}
            </CommandGroup>
          )}

          {resultats.projets.length > 0 ? (
            <>
              <CommandSeparator />
              <CommandGroup heading="Projets">
                {resultats.projets.map((p) => (
                  <CommandItem
                    key={p.id}
                    value={`projet ${p.id}`}
                    keywords={[p.name]}
                    onSelect={() => aller("/projets/$id", { id: p.id })}
                  >
                    <FolderKanban className="mr-2 size-4 shrink-0" />
                    <span className="truncate">{p.name}</span>
                    <CommandShortcut>{projectStatusMeta(p.status).label}</CommandShortcut>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          ) : null}

          {resultats.contacts.length > 0 ? (
            <>
              <CommandSeparator />
              <CommandGroup heading="Contacts">
                {resultats.contacts.map((c) => (
                  <CommandItem
                    key={c.id}
                    // La saisie fait partie de la valeur : la fiche est déjà retenue (un
                    // numéro se trouve avec ou sans espaces) et `cmdk`, qui ne relit pas
                    // `keywords` d'une frappe à l'autre, ne doit pas l'écarter.
                    value={`contact ${c.id} ${saisie}`}
                    onSelect={() => aller("/contacts/$id", { id: c.id })}
                  >
                    <Users className="mr-2 size-4 shrink-0" />
                    <span className="truncate">{contactName(c)}</span>
                    {c.company ? <CommandShortcut>{c.company}</CommandShortcut> : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          ) : null}

          {resultats.taches.length > 0 ? (
            <>
              <CommandSeparator />
              <CommandGroup heading="Tâches">
                {resultats.taches.map((t) => (
                  <CommandItem
                    key={t.id}
                    value={`tâche ${t.id}`}
                    keywords={[t.title]}
                    onSelect={() =>
                      ensuite(() => {
                        setTache(t);
                        setOuverte("tache");
                      })
                    }
                  >
                    <CheckSquare className="mr-2 size-4 shrink-0" />
                    <span className="truncate">{t.title}</span>
                    <CommandShortcut>{statusMeta(t.status).short}</CommandShortcut>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          ) : null}

          {resultats.evenements.length > 0 ? (
            <>
              <CommandSeparator />
              <CommandGroup heading="Rendez-vous">
                {resultats.evenements.map((e) => (
                  <CommandItem
                    key={e.id}
                    value={`rendez-vous ${e.id}`}
                    keywords={[e.title, e.location ?? ""]}
                    onSelect={() =>
                      ensuite(() => {
                        setRdv(e);
                        setOuverte("rdv");
                      })
                    }
                  >
                    <CalendarDays className="mr-2 size-4 shrink-0" />
                    <span className="truncate">{e.title}</span>
                    <CommandShortcut>
                      {format(parseISO(e.starts_at), "d MMM", { locale: fr })}
                    </CommandShortcut>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          ) : null}

          <CommandSeparator />
          <CommandGroup heading="Aller à">
            {PAGES.filter((p) => voitFinances || p.to !== "/finances").map((p) => (
              <CommandItem key={p.to} value={`aller ${p.label}`} onSelect={() => aller(p.to)}>
                <p.icon className="mr-2 size-4 shrink-0" />
                {p.label}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>

      {/* Les dialogues vivent ici, hors des pages : c'est ce qui permet de
          créer quoi que ce soit sans quitter l'écran courant. */}
      <TaskDialog open={creation === "tache"} onOpenChange={() => setCreation(null)} />
      <ContactDialog open={creation === "contact"} onOpenChange={() => setCreation(null)} />
      <EventDialog open={creation === "rdv"} onOpenChange={() => setCreation(null)} />
      <TransactionDialog open={creation === "operation"} onOpenChange={() => setCreation(null)} />
      <ProjectDialog open={creation === "projet"} onOpenChange={() => setCreation(null)} />
      <TaskDialog open={ouverte === "tache"} onOpenChange={() => setOuverte(null)} task={tache} />
      <EventDialog open={ouverte === "rdv"} onOpenChange={() => setOuverte(null)} event={rdv} />
    </>
  );
}

/** Le bouton qui ouvre la palette, avec son raccourci affiché. */
export function BoutonRecherche({ onClick, compact }: { onClick: () => void; compact?: boolean }) {
  if (compact) {
    return (
      <button
        onClick={onClick}
        aria-label="Rechercher"
        className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Search className="size-4" />
      </button>
    );
  }
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-full bg-sidebar-accent/60 px-4 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
    >
      <Search className="size-4 shrink-0" />
      <span className="flex-1 text-left">Rechercher…</span>
      <kbd className="rounded border border-border px-1.5 py-0.5 text-[10px] font-medium">⌘K</kbd>
    </button>
  );
}
