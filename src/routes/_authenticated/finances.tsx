import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  endOfMonth,
  endOfYear,
  format,
  isWithinInterval,
  parseISO,
  startOfMonth,
  startOfYear,
  subMonths,
} from "date-fns";
import { fr } from "date-fns/locale";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  ListFilter,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from "lucide-react";

import { PageHeader } from "@/components/app-shell";
import { EmptyState } from "@/components/empty-state";
import { TransactionDialog } from "@/components/transaction-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
import { transactionsApi, useContacts, useTransactions } from "@/lib/data";
import { useDroits } from "@/lib/espace";
import { centimes, enEuros } from "@/lib/projets";
import { chercheur } from "@/lib/recherche";
import {
  TX_CATEGORIES,
  TX_DIRECTIONS,
  contactName,
  formatMoney,
  txCategoryLabel,
  txDirectionMeta,
  type Contact,
  type Transaction,
} from "@/lib/solo";
import { notifyError, notifySuccess } from "@/lib/notify";
import { useJour } from "@/hooks/useMaintenant";

export const Route = createFileRoute("/_authenticated/finances")({
  head: () => ({
    meta: [
      { title: "Finances — OCRM" },
      {
        name: "description",
        content: "Suivez vos encaissements, vos dépenses et votre solde, mois par mois.",
      },
      { property: "og:title", content: "Finances — OCRM" },
      {
        property: "og:description",
        content: "Trésorerie, opérations reçues et payées.",
      },
    ],
  }),
  component: FinancesPage,
});

/* ── Période ─────────────────────────────────────────────────────────────── */

type PeriodKey = "mois" | "mois_dernier" | "trimestre" | "annee" | "tout";

const PERIODS: { value: PeriodKey; label: string }[] = [
  { value: "mois", label: "Ce mois" },
  { value: "mois_dernier", label: "Mois dernier" },
  { value: "trimestre", label: "3 derniers mois" },
  { value: "annee", label: "Cette année" },
  { value: "tout", label: "Depuis le début" },
];

/** Bornes de la période choisie, ou null quand tout l'historique est demandé. */
function periodRange(key: PeriodKey): { start: Date; end: Date } | null {
  const now = new Date();
  switch (key) {
    case "mois":
      return { start: startOfMonth(now), end: endOfMonth(now) };
    case "mois_dernier": {
      const m = subMonths(now, 1);
      return { start: startOfMonth(m), end: endOfMonth(m) };
    }
    case "trimestre":
      return { start: startOfMonth(subMonths(now, 2)), end: endOfMonth(now) };
    case "annee":
      return { start: startOfYear(now), end: endOfYear(now) };
    default:
      return null;
  }
}

/* ── Export ──────────────────────────────────────────────────────────────── */

const csvCell = (v: string | null | undefined) => {
  let s = v ?? "";
  // Un tableur exécuterait une cellule commençant par = + - @ comme une
  // formule : une apostrophe la neutralise (injection de formule CSV).
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  s = s.replace(/"/g, '""');
  return /[";\r\n]/.test(s) ? `"${s}"` : s;
};

const nomDuContact = (contacts: Contact[] | undefined, id: string | null) => {
  const c = id ? contacts?.find((x) => x.id === id) : undefined;
  return c ? contactName(c) : "";
};

function exportCsv(rows: Transaction[], contacts: Contact[] | undefined, periodLabel: string) {
  const header = ["Date", "Sens", "Libellé", "Montant", "Devise", "Catégorie", "Moyen", "Contact"];
  const body = rows.map((t) =>
    [
      t.occurred_on,
      txDirectionMeta(t.direction).short,
      t.label,
      // Virgule décimale : c'est ce qu'attend un tableur français.
      String(Number(t.amount).toFixed(2)).replace(".", ","),
      t.currency,
      txCategoryLabel(t.category),
      t.payment_method,
      nomDuContact(contacts, t.contact_id),
    ]
      .map(csvCell)
      .join(";"),
  );
  const csv = "﻿" + [header.join(";"), ...body].join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `operations-ocrm-${periodLabel}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/* ── Page ────────────────────────────────────────────────────────────────── */

function FinancesPage() {
  const { voitFinances, espace, pret } = useDroits();
  if (!pret) return <Skeleton className="h-64 rounded-xl" />;
  if (!voitFinances) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Finances" description="Encaissements, dépenses et solde." />
        <section className="card-soft p-5 text-sm text-muted-foreground">
          Les finances de « {espace?.name} » sont réservées à ses propriétaires.
        </section>
      </div>
    );
  }
  return <Finances />;
}

function Finances() {
  const { data: transactions, isLoading } = useTransactions();
  const { data: contacts } = useContacts();
  const remove = transactionsApi.useRemove();

  const [period, setPeriod] = useState<PeriodKey>("mois");
  const [query, setQuery] = useState("");
  const [direction, setDirection] = useState("toutes");
  const [category, setCategory] = useState("toutes");
  const [sortKey, setSortKey] = useState<"date" | "montant">("date");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [toDelete, setToDelete] = useState<Transaction | null>(null);

  /** Opérations de la période : c'est la base de tous les chiffres affichés. */
  const jour = useJour();
  const inPeriod = useMemo(() => {
    const range = periodRange(period);
    return (transactions ?? []).filter(
      (t) => !range || isWithinInterval(parseISO(t.occurred_on), range),
    );
    // `jour` : « ce mois-ci » change à minuit, même page ouverte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions, period, jour]);

  const list = useMemo(() => {
    const trouve = chercheur(query);
    const rows = inPeriod.filter((t) => {
      if (direction !== "toutes" && t.direction !== direction) return false;
      if (category !== "toutes" && t.category !== category) return false;
      const c = contacts?.find((x) => x.id === t.contact_id);
      return trouve([t.label, t.description, t.payment_method, c ? contactName(c) : null]);
    });
    return [...rows].sort((a, b) =>
      sortKey === "montant"
        ? Number(b.amount) - Number(a.amount)
        : b.occurred_on.localeCompare(a.occurred_on),
    );
  }, [inPeriod, contacts, query, direction, category, sortKey]);

  /** Les totaux suivent la période, pas les filtres : ils restent comparables. */
  const totals = useMemo(() => {
    const euros = enEuros(inPeriod);
    const somme = (sens: string) =>
      euros.filter((t) => t.direction === sens).reduce((s, t) => s + Number(t.amount), 0);
    const recu = centimes(somme("recu"));
    const paye = centimes(somme("paye"));
    return {
      recu,
      paye,
      net: centimes(recu - paye),
      autresDevises: inPeriod.length - euros.length,
    };
  }, [inPeriod]);

  /** Somme signée des lignes réellement affichées, filtres et recherche compris. */
  const filteredSum = useMemo(
    () =>
      centimes(
        enEuros(list).reduce((s, t) => s + (t.direction === "recu" ? 1 : -1) * Number(t.amount), 0),
      ),
    [list],
  );

  const activeFilterCount = (direction !== "toutes" ? 1 : 0) + (category !== "toutes" ? 1 : 0);
  const resetFilters = () => {
    setDirection("toutes");
    setCategory("toutes");
  };

  const periodLabel = PERIODS.find((p) => p.value === period)?.label ?? "";

  async function confirmDelete() {
    if (!toDelete) return;
    try {
      await remove.mutateAsync(toDelete.id);
      notifySuccess("Opération supprimée");
    } catch (err) {
      notifyError("Suppression impossible", { description: (err as Error).message });
    } finally {
      setToDelete(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Finances"
        description="Vos encaissements, vos dépenses et votre solde."
        action={
          <div className="flex gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Plus d'actions">
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  disabled={list.length === 0}
                  onSelect={() => exportCsv(list, contacts, periodLabel.toLowerCase())}
                >
                  <Download className="size-4" /> Exporter les {list.length} opérations affichées
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              onClick={() => {
                setEditing(null);
                setOpen(true);
              }}
            >
              <Plus className="size-4" />
              Nouvelle opération
            </Button>
          </div>
        }
      />

      {/* Un seul bloc de synthèse au lieu de trois : le solde porte la période,
          les deux sous-totaux l'expliquent. */}
      <section className="gradient-accent glow-accent mb-4 rounded-[28px] p-6 text-primary-foreground md:p-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] opacity-80">
          Solde · {periodLabel.toLowerCase()}
        </p>
        <p className="stat-value-lg mt-2">{formatMoney(totals.net)}</p>
        <div className="mt-5 flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <span>
            <span className="font-semibold tabular-nums">+{formatMoney(totals.recu)}</span>
            <span className="ml-1.5 opacity-80">reçus</span>
          </span>
          <span>
            <span className="font-semibold tabular-nums">−{formatMoney(totals.paye)}</span>
            <span className="ml-1.5 opacity-80">payés</span>
          </span>
          <span className="opacity-80">
            {inPeriod.length} opération{inPeriod.length > 1 ? "s" : ""}
          </span>
          {totals.autresDevises > 0 && (
            <span className="opacity-80">
              dont {totals.autresDevises} en autre devise, hors solde
            </span>
          )}
        </div>
      </section>

      {/* Barre d'outils : période, recherche, filtres repliés, tri. */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Select value={period} onValueChange={(v) => setPeriod(v as PeriodKey)}>
          <SelectTrigger className="w-48" aria-label="Choisir la période">
            <span className="text-muted-foreground">Période&nbsp;:&nbsp;</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PERIODS.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Libellé, moyen de paiement, contact..."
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
                <p className="stat-label mb-2">Sens</p>
                <div className="flex flex-wrap gap-1.5">
                  {[{ value: "toutes", label: "Tous" }, ...TX_DIRECTIONS].map((d) => (
                    <button
                      key={d.value}
                      onClick={() => setDirection(d.value)}
                      className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                        direction === d.value
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {"short" in d ? d.short : d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="stat-label mb-2">Catégorie</p>
                <div className="flex flex-wrap gap-1.5">
                  {[{ value: "toutes", label: "Toutes" }, ...TX_CATEGORIES].map((c) => (
                    <button
                      key={c.value}
                      onClick={() => setCategory(c.value)}
                      className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                        category === c.value
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {activeFilterCount > 0 && (
                <Button variant="outline" size="sm" className="w-full" onClick={resetFilters}>
                  Réinitialiser les filtres
                </Button>
              )}
            </div>
          </PopoverContent>
        </Popover>

        <Select value={sortKey} onValueChange={(v) => setSortKey(v as "date" | "montant")}>
          <SelectTrigger className="w-40" aria-label="Trier les opérations">
            <span className="text-muted-foreground">Tri&nbsp;:&nbsp;</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="date">Date</SelectItem>
            <SelectItem value="montant">Montant</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {activeFilterCount > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {direction !== "toutes" && (
            <button
              onClick={() => setDirection("toutes")}
              className="inline-flex items-center gap-1 rounded-full bg-primary/15 py-1 pl-2.5 pr-1.5 text-xs font-semibold text-primary"
            >
              {txDirectionMeta(direction).label}
              <X className="size-3" />
            </button>
          )}
          {category !== "toutes" && (
            <button
              onClick={() => setCategory("toutes")}
              className="inline-flex items-center gap-1 rounded-full bg-primary/15 py-1 pl-2.5 pr-1.5 text-xs font-semibold text-primary"
            >
              {txCategoryLabel(category)}
              <X className="size-3" />
            </button>
          )}
          <button
            onClick={resetFilters}
            className="ml-1 text-xs text-muted-foreground underline-offset-4 hover:underline"
          >
            Tout effacer
          </button>
          {/* Le cartouche du haut reste calé sur la période. Sans ce rappel,
              « 27 opérations » en tête et 5 lignes en dessous se lit de travers. */}
          <span className="ml-auto text-xs text-muted-foreground">
            Sélection&nbsp;:{" "}
            <span className="font-semibold tabular-nums text-foreground">
              {list.length} opération{list.length > 1 ? "s" : ""}
            </span>{" "}
            ·{" "}
            <span className="font-semibold tabular-nums text-foreground">
              {formatMoney(filteredSum)}
            </span>
          </span>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title={inPeriod.length === 0 ? "Aucune opération sur la période" : "Aucun résultat"}
          description={
            inPeriod.length === 0
              ? "Enregistrez vos sommes reçues et payées, ou choisissez une autre période."
              : "Changez de filtre ou effacez la recherche."
          }
        >
          {inPeriod.length === 0 ? (
            <Button
              onClick={() => {
                setEditing(null);
                setOpen(true);
              }}
            >
              <Plus className="size-4" />
              Nouvelle opération
            </Button>
          ) : null}
        </EmptyState>
      ) : (
        <div className="card-soft divide-y divide-border/40">
          {list.map((t) => {
            const meta = txDirectionMeta(t.direction);
            const linked = contacts?.find((c) => c.id === t.contact_id);
            const positive = t.direction === "recu";
            return (
              <div key={t.id} className="group flex items-center gap-3 px-4 py-3.5">
                <span
                  className={`flex size-11 shrink-0 items-center justify-center rounded-full ${meta.class}`}
                >
                  {positive ? (
                    <ArrowDownLeft className="size-5" />
                  ) : (
                    <ArrowUpRight className="size-5" />
                  )}
                </span>
                <button
                  className="min-w-0 flex-1 text-left"
                  onClick={() => {
                    setEditing(t);
                    setOpen(true);
                  }}
                >
                  <p className="truncate font-semibold">{t.label}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {format(parseISO(t.occurred_on), "d MMMM yyyy", { locale: fr })} ·{" "}
                    {txCategoryLabel(t.category)}
                    {linked ? ` · ${contactName(linked)}` : ""}
                    {t.payment_method ? ` · ${t.payment_method}` : ""}
                  </p>
                </button>
                <div className="shrink-0 text-right">
                  <p
                    className={`font-bold tabular-nums ${positive ? "text-success" : "text-foreground"}`}
                  >
                    {positive ? "+" : "−"}
                    {formatMoney(Number(t.amount), t.currency)}
                  </p>
                  <Badge className={meta.class}>{meta.short}</Badge>
                </div>
                {/* Actions discrètes : la ligne entière ouvre déjà l'édition. */}
                <div className="flex shrink-0 items-center opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Modifier ${t.label}`}
                    onClick={() => {
                      setEditing(t);
                      setOpen(true);
                    }}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Supprimer ${t.label}`}
                    onClick={() => setToDelete(t)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <TransactionDialog open={open} onOpenChange={setOpen} transaction={editing} />

      <AlertDialog open={!!toDelete} onOpenChange={(v) => !v && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette opération ?</AlertDialogTitle>
            <AlertDialogDescription>
              « {toDelete?.label} » sera définitivement supprimée de votre suivi.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Supprimer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
