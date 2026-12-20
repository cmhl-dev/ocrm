import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Briefcase,
  Building2,
  Download,
  LayoutGrid,
  ListFilter,
  Mail,
  MoreHorizontal,
  Phone,
  Plus,
  Search,
  Table as TableIcon,
  Tag,
  Trash2,
  Users,
  X,
} from "lucide-react";

import { PageHeader } from "@/components/app-shell";
import { ContactDialog } from "@/components/contact-dialog";
import { EmptyState } from "@/components/empty-state";
import { TagInput } from "@/components/tag-input";
import { collectTags, sameTag } from "@/lib/tags";
import { useDroits } from "@/lib/espace";
import { pourChacune } from "@/lib/lots";
import { chercheur } from "@/lib/recherche";
import { TagManagerDialog } from "@/components/tag-manager";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { contactsApi, useContacts } from "@/lib/data";
import { CATEGORIES, categoryMeta, contactName, initials, type Contact } from "@/lib/solo";
import { notifySuccess, notifyError } from "@/lib/notify";

export const Route = createFileRoute("/_authenticated/contacts/")({
  head: () => ({
    meta: [
      { title: "Contacts — OCRM" },
      {
        name: "description",
        content:
          "Votre mini-CRM : clients, prospects, fournisseurs et partenaires au même endroit.",
      },
      { property: "og:title", content: "Contacts — OCRM" },
      { property: "og:description", content: "Gérez vos clients et prospects simplement." },
    ],
  }),
  component: ContactsPage,
});

type SortKey = "nom" | "entreprise" | "poste" | "categorie" | "email" | "telephone" | "recent";

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "nom", label: "Nom" },
  { key: "entreprise", label: "Entreprise" },
  { key: "poste", label: "Poste" },
  { key: "categorie", label: "Catégorie" },
  { key: "email", label: "E-mail" },
  { key: "telephone", label: "Téléphone" },
];

const sortValue = (c: Contact, key: SortKey) => {
  switch (key) {
    case "nom":
      return contactName(c);
    case "entreprise":
      return c.company ?? "";
    case "poste":
      return c.job_title ?? "";
    case "categorie":
      return categoryMeta(c.category).label;
    case "email":
      return c.email ?? "";
    case "telephone":
      return c.phone ?? "";
    case "recent":
      return c.updated_at;
  }
};

/* ── Export ──────────────────────────────────────────────────────────────── */

const csvCell = (v: string | null | undefined) => {
  let s = v ?? "";
  // Un tableur exécuterait une cellule commençant par = + - @ comme une
  // formule : une apostrophe la neutralise (injection de formule CSV).
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  s = s.replace(/"/g, '""');
  return /[";\r\n]/.test(s) ? `"${s}"` : s;
};

function exportCsv(rows: Contact[]) {
  const header = [
    "Prénom",
    "Nom",
    "Entreprise",
    "Poste",
    "Catégorie",
    "E-mail",
    "Téléphone",
    "Adresse",
    "Site web",
    "Étiquettes",
    "Notes",
  ];
  const body = rows.map((c) =>
    [
      c.first_name,
      c.last_name,
      c.company,
      c.job_title,
      categoryMeta(c.category).label,
      c.email,
      c.phone,
      c.address,
      c.website,
      (c.tags ?? []).join(", "),
      c.notes,
    ]
      .map(csvCell)
      .join(";"),
  );
  // Point-virgule et BOM : Excel en français ouvre alors le fichier correctement.
  const csv = "﻿" + [header.join(";"), ...body].join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `contacts-ocrm-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/* ── Ajout d'étiquette en masse ──────────────────────────────────────────── */

function BulkTagDialog({
  open,
  onOpenChange,
  count,
  suggestions,
  onApply,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  count: number;
  suggestions: string[];
  onApply: (tags: string[]) => Promise<void>;
}) {
  const [tags, setTags] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) setTags([]);
        onOpenChange(v);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ajouter des étiquettes</DialogTitle>
          <DialogDescription>
            Elles seront ajoutées à {count} contact{count > 1 ? "s" : ""}, sans retirer les
            étiquettes existantes.
          </DialogDescription>
        </DialogHeader>
        <TagInput value={tags} onChange={setTags} suggestions={suggestions} />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button
            disabled={tags.length === 0 || busy}
            onClick={async () => {
              setBusy(true);
              await onApply(tags);
              setBusy(false);
              setTags([]);
              onOpenChange(false);
            }}
          >
            Appliquer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── Page ────────────────────────────────────────────────────────────────── */

function ContactsPage() {
  const { peutModifier } = useDroits();
  const { data: contacts, isLoading } = useContacts();
  const navigate = useNavigate();
  const update = contactsApi.useUpdate();
  const remove = contactsApi.useRemove();

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string>("tous");
  const [activeTags, setActiveTags] = useState<string[]>([]);
  const [view, setView] = useState<"cartes" | "tableau">("cartes");
  const [sortKey, setSortKey] = useState<SortKey>("nom");
  const [sortAsc, setSortAsc] = useState(true);
  const [open, setOpen] = useState(false);
  const [tagManagerOpen, setTagManagerOpen] = useState(false);
  const [bulkTagOpen, setBulkTagOpen] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const allTags = useMemo(() => collectTags(contacts ?? []), [contacts]);

  const filtered = useMemo(() => {
    const trouve = chercheur(query);
    const list = (contacts ?? []).filter((c) => {
      const matchQ = trouve([
        c.first_name,
        c.last_name,
        c.company,
        c.job_title,
        c.email,
        c.phone,
        c.notes,
        ...(c.tags ?? []),
      ]);
      // Cumul des étiquettes : un contact doit les porter toutes.
      const matchTags = activeTags.every((t) => (c.tags ?? []).some((x) => sameTag(x, t)));
      return matchQ && matchTags && (filter === "tous" || c.category === filter);
    });
    return [...list].sort((a, b) => {
      const r =
        sortKey === "recent"
          ? sortValue(b, "recent").localeCompare(sortValue(a, "recent"))
          : sortValue(a, sortKey).localeCompare(sortValue(b, sortKey), "fr", {
              sensitivity: "base",
            });
      return sortAsc ? r : -r;
    });
  }, [contacts, query, filter, activeTags, sortKey, sortAsc]);

  // Seules les lignes visibles comptent : après un filtre, « Supprimer » ne doit
  // pas emporter des contacts cochés qu'on ne voit plus.
  const selectedContacts = useMemo(
    () => filtered.filter((c) => selected.has(c.id)),
    [filtered, selected],
  );

  const activeFilterCount = (filter !== "tous" ? 1 : 0) + activeTags.length;

  const resetFilters = () => {
    setFilter("tous");
    setActiveTags([]);
  };

  function toggleSort(key: SortKey) {
    if (key === sortKey) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  }

  const toggleOne = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allShownSelected = filtered.length > 0 && filtered.every((c) => selected.has(c.id));
  const toggleAllShown = () =>
    setSelected((s) => {
      const next = new Set(s);
      if (allShownSelected) filtered.forEach((c) => next.delete(c.id));
      else filtered.forEach((c) => next.add(c.id));
      return next;
    });

  /** Un échec n'annule pas les autres : le message dit combien ont échoué. */
  async function bulkAddTags(tags: string[]) {
    setBusy(true);
    try {
      await pourChacune(selectedContacts, async (c) => {
        const current = c.tags ?? [];
        const merged = [...current];
        for (const t of tags) if (!merged.some((x) => sameTag(x, t))) merged.push(t);
        if (merged.length !== current.length) {
          await update.mutateAsync({ id: c.id, values: { tags: merged } });
        }
      });
      notifySuccess(`Étiquettes ajoutées à ${selectedContacts.length} contact(s)`);
    } catch (err) {
      notifyError("Mise à jour impossible", { description: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function bulkSetCategory(category: string) {
    setBusy(true);
    try {
      await pourChacune(
        selectedContacts.filter((c) => c.category !== category),
        (c) =>
          update.mutateAsync({
            id: c.id,
            values: { category: category as Contact["category"] },
          }),
      );
      notifySuccess(`Catégorie appliquée à ${selectedContacts.length} contact(s)`);
    } catch (err) {
      notifyError("Mise à jour impossible", { description: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function bulkDelete() {
    setBusy(true);
    try {
      await pourChacune(selectedContacts, (c) => remove.mutateAsync(c.id));
      notifySuccess(`${selectedContacts.length} contact(s) supprimé(s)`);
      setSelected(new Set());
      setConfirmBulkDelete(false);
    } catch (err) {
      notifyError("Suppression impossible", { description: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Contacts"
        description="Vos clients, prospects et partenaires."
        action={
          <div className="flex gap-2">
            {/* Les actions rares vivent dans ce menu : une seule action
                principale visible, pas de bouton concurrent. */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Plus d'actions">
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {peutModifier && (
                  <DropdownMenuItem onSelect={() => setTagManagerOpen(true)}>
                    <Tag className="size-4" /> Gérer les étiquettes
                  </DropdownMenuItem>
                )}
                {/* Masqué pendant une sélection : la barre d'actions groupées
                    porte alors le seul export pertinent, celui de la sélection. */}
                {selectedContacts.length === 0 && (
                  <>
                    {peutModifier && <DropdownMenuSeparator />}
                    <DropdownMenuItem
                      disabled={filtered.length === 0}
                      onSelect={() => exportCsv(filtered)}
                    >
                      <Download className="size-4" /> Exporter les {filtered.length} contacts
                      affichés
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            {peutModifier && (
              <Button onClick={() => setOpen(true)}>
                <Plus className="size-4" /> Nouveau contact
              </Button>
            )}
          </div>
        }
      />

      {/* Barre d'outils : recherche, filtres repliés, tri, affichage. */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nom, entreprise, poste, étiquette, note..."
            className="pl-9"
          />
        </div>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline">
              <ListFilter className="size-4" />
              Filtrer
              {activeFilterCount > 0 && (
                <span className="ml-1 inline-flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold tabular-nums text-primary-foreground">
                  {activeFilterCount}
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80">
            <div className="space-y-4">
              <div>
                <p className="stat-label mb-2">Catégorie</p>
                <div className="flex flex-wrap gap-1.5">
                  {[{ value: "tous", label: "Toutes" }, ...CATEGORIES].map((c) => (
                    <button
                      key={c.value}
                      onClick={() => setFilter(c.value)}
                      className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                        filter === c.value
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {allTags.length > 0 && (
                <div>
                  <p className="stat-label mb-2">Étiquettes · cumulables</p>
                  <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                    {allTags.map((t) => {
                      const on = activeTags.some((x) => sameTag(x, t));
                      return (
                        <button
                          key={t}
                          onClick={() =>
                            setActiveTags((cur) =>
                              on ? cur.filter((x) => !sameTag(x, t)) : [...cur, t],
                            )
                          }
                          className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                            on
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          #{t}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeFilterCount > 0 && (
                <Button variant="outline" size="sm" className="w-full" onClick={resetFilters}>
                  Réinitialiser les filtres
                </Button>
              )}
            </div>
          </PopoverContent>
        </Popover>

        <Select
          value={sortKey}
          onValueChange={(v) => {
            setSortKey(v as SortKey);
            // Un tri inversé depuis l'en-tête du tableau ne doit pas rester :
            // « Plus récents » montrait alors les plus anciens.
            setSortAsc(true);
          }}
        >
          <SelectTrigger className="w-48" aria-label="Trier les contacts">
            <span className="text-muted-foreground">Tri&nbsp;:&nbsp;</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="nom">Nom</SelectItem>
            <SelectItem value="entreprise">Entreprise</SelectItem>
            <SelectItem value="poste">Poste</SelectItem>
            <SelectItem value="categorie">Catégorie</SelectItem>
            <SelectItem value="email">E-mail</SelectItem>
            <SelectItem value="telephone">Téléphone</SelectItem>
            <SelectItem value="recent">Plus récents</SelectItem>
          </SelectContent>
        </Select>

        <div className="inline-flex rounded-lg border border-border p-0.5">
          {(
            [
              { value: "cartes", label: "Cartes", icon: LayoutGrid },
              { value: "tableau", label: "Tableau", icon: TableIcon },
            ] as const
          ).map((v) => (
            <button
              key={v.value}
              onClick={() => setView(v.value)}
              aria-pressed={view === v.value}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors ${
                view === v.value
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <v.icon className="size-4" /> {v.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ce qui est filtré reste visible même popover fermé, et se retire d'un clic. */}
      {activeFilterCount > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {filter !== "tous" && (
            <button
              onClick={() => setFilter("tous")}
              className="inline-flex items-center gap-1 rounded-full bg-primary/15 py-1 pl-2.5 pr-1.5 text-xs font-semibold text-primary"
            >
              {categoryMeta(filter).label}
              <X className="size-3" />
            </button>
          )}
          {activeTags.map((t) => (
            <button
              key={t}
              onClick={() => setActiveTags((cur) => cur.filter((x) => !sameTag(x, t)))}
              className="inline-flex items-center gap-1 rounded-full bg-primary/15 py-1 pl-2.5 pr-1.5 text-xs font-semibold text-primary"
            >
              #{t}
              <X className="size-3" />
            </button>
          ))}
          <button
            onClick={resetFilters}
            className="ml-1 text-xs text-muted-foreground underline-offset-4 hover:underline"
          >
            Tout effacer
          </button>
        </div>
      )}

      {/* Une seule ligne de sélection : elle devient la barre d'actions
          groupées dès qu'un contact est coché, au lieu d'en empiler deux. */}
      <div className="mb-3 flex min-h-9 flex-wrap items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <Checkbox
            checked={allShownSelected}
            onCheckedChange={toggleAllShown}
            aria-label="Tout sélectionner"
          />
          {selectedContacts.length > 0 ? (
            <span className="font-semibold tabular-nums text-foreground">
              {selectedContacts.length} sélectionné{selectedContacts.length > 1 ? "s" : ""}
            </span>
          ) : (
            <>Tout sélectionner ({filtered.length})</>
          )}
        </label>

        {selectedContacts.length > 0 && (
          <>
            <div className="flex flex-1 flex-wrap gap-2">
              {peutModifier && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setBulkTagOpen(true)}
                  >
                    <Tag className="size-4" /> Ajouter une étiquette
                  </Button>
                  <Select value="" onValueChange={bulkSetCategory} disabled={busy}>
                    <SelectTrigger className="h-9 w-44" aria-label="Changer la catégorie">
                      <SelectValue placeholder="Changer la catégorie" />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => exportCsv(selectedContacts)}
              >
                <Download className="size-4" /> Exporter la sélection
              </Button>
              {peutModifier && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setConfirmBulkDelete(true)}
                >
                  <Trash2 className="size-4" /> Supprimer
                </Button>
              )}
            </div>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              <X className="size-4" /> Annuler
            </Button>
          </>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title={contacts?.length ? "Aucun résultat" : "Aucun contact"}
          description={
            contacts?.length
              ? "Essayez un autre mot-clé ou changez de filtre."
              : "Ajoutez votre premier contact pour commencer à suivre vos clients et prospects."
          }
        >
          {contacts?.length || !peutModifier ? null : (
            <Button onClick={() => setOpen(true)}>Ajouter un contact</Button>
          )}
        </EmptyState>
      ) : view === "tableau" ? (
        <div className="card-soft overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10" />
                {COLUMNS.map((col) => (
                  <TableHead key={col.key}>
                    <button
                      onClick={() => toggleSort(col.key)}
                      className="inline-flex items-center gap-1 font-medium hover:text-foreground"
                      aria-label={`Trier par ${col.label}`}
                    >
                      {col.label}
                      {sortKey === col.key ? (
                        sortAsc ? (
                          <ArrowUp className="size-3.5" />
                        ) : (
                          <ArrowDown className="size-3.5" />
                        )
                      ) : null}
                    </button>
                  </TableHead>
                ))}
                <TableHead>Étiquettes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((c) => {
                const meta = categoryMeta(c.category);
                return (
                  <TableRow
                    key={c.id}
                    className="cursor-pointer"
                    onClick={() => navigate({ to: "/contacts/$id", params: { id: c.id } })}
                  >
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selected.has(c.id)}
                        onCheckedChange={() => toggleOne(c.id)}
                        aria-label={`Sélectionner ${contactName(c)}`}
                      />
                    </TableCell>
                    <TableCell className="font-medium">{contactName(c)}</TableCell>
                    <TableCell>{c.company || "—"}</TableCell>
                    <TableCell>{c.job_title || "—"}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={meta.class}>
                        {meta.label}
                      </Badge>
                    </TableCell>
                    <TableCell>{c.email || "—"}</TableCell>
                    <TableCell>{c.phone || "—"}</TableCell>
                    <TableCell>
                      <span className="text-xs text-muted-foreground">
                        {(c.tags ?? []).length ? (c.tags ?? []).map((t) => `#${t}`).join(" ") : "—"}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => {
            const meta = categoryMeta(c.category);
            const isSel = selected.has(c.id);
            return (
              <div
                key={c.id}
                className={`card-soft group relative p-4 transition-shadow hover:shadow-md ${
                  isSel ? "ring-2 ring-primary" : ""
                }`}
              >
                <div
                  className={`absolute left-3 top-3 z-10 transition-opacity ${
                    isSel ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                  }`}
                >
                  <Checkbox
                    checked={isSel}
                    onCheckedChange={() => toggleOne(c.id)}
                    aria-label={`Sélectionner ${contactName(c)}`}
                  />
                </div>

                <Link to="/contacts/$id" params={{ id: c.id }} className="block">
                  <div className="flex items-start gap-3">
                    <span className={`avatar-dot ${meta.avatar}`}>{initials(c)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium group-hover:text-primary">
                        {contactName(c)}
                      </p>
                      {c.job_title ? (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                          <Briefcase className="size-3 shrink-0" />
                          <span className="truncate">{c.job_title}</span>
                        </p>
                      ) : null}
                      {c.company ? (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                          <Building2 className="size-3 shrink-0" />
                          <span className="truncate">{c.company}</span>
                        </p>
                      ) : null}
                    </div>
                    <Badge variant="outline" className={meta.class}>
                      {meta.label}
                    </Badge>
                  </div>
                  <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                    {c.email ? (
                      <p className="flex items-center gap-1.5">
                        <Mail className="size-3 shrink-0" />
                        <span className="truncate">{c.email}</span>
                      </p>
                    ) : null}
                    {c.phone ? (
                      <p className="flex items-center gap-1.5">
                        <Phone className="size-3 shrink-0" />
                        <span className="truncate">{c.phone}</span>
                      </p>
                    ) : null}
                  </div>
                  {(c.tags ?? []).length ? (
                    <div className="mt-3 flex flex-wrap gap-1">
                      {(c.tags ?? []).slice(0, 4).map((t) => (
                        <span
                          key={t}
                          className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </Link>
              </div>
            );
          })}
        </div>
      )}

      <ContactDialog open={open} onOpenChange={setOpen} />
      <TagManagerDialog
        open={tagManagerOpen}
        onOpenChange={setTagManagerOpen}
        contacts={contacts ?? []}
      />
      <BulkTagDialog
        open={bulkTagOpen}
        onOpenChange={setBulkTagOpen}
        count={selectedContacts.length}
        suggestions={allTags}
        onApply={bulkAddTags}
      />

      <AlertDialog open={confirmBulkDelete} onOpenChange={setConfirmBulkDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Supprimer {selectedContacts.length} contact{selectedContacts.length > 1 ? "s" : ""} ?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est définitive. Les événements et tâches liés seront conservés, sans
              contact.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={bulkDelete}>Supprimer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
