import { useMemo, useState } from "react";
import { Check, Pencil, Tag, Trash2, X } from "lucide-react";
import { EmptyInline } from "@/components/empty-state";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { pourChacune } from "@/lib/lots";
import { normalizeTag, sameTag } from "@/lib/tags";
import { contactsApi } from "@/lib/data";
import type { Contact } from "@/lib/solo";
import { notifySuccess, notifyError, notifyValidation } from "@/lib/notify";

/**
 * Renommer ou supprimer une étiquette partout à la fois.
 *
 * Les étiquettes n'ont pas de table dédiée : elles vivent dans le tableau
 * `tags` de chaque contact. Une opération globale se traduit donc par une
 * mise à jour de chaque contact concerné, séquentiellement pour que l'échec
 * de l'un n'emporte pas les autres.
 */
export function TagManagerDialog({
  open,
  onOpenChange,
  contacts,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  contacts: Contact[];
}) {
  const update = contactsApi.useUpdate();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [toDelete, setToDelete] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const tags = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const c of contacts) {
      for (const raw of c.tags ?? []) {
        const key = raw.toLocaleLowerCase("fr");
        const found = counts.get(key);
        if (found) found.count += 1;
        else counts.set(key, { label: raw, count: 1 });
      }
    }
    return [...counts.values()].sort((a, b) => a.label.localeCompare(b.label, "fr"));
  }, [contacts]);

  const holders = (tag: string) =>
    contacts.filter((c) => (c.tags ?? []).some((t) => sameTag(t, tag)));

  async function rename(from: string) {
    const to = normalizeTag(draft);
    if (!to) return setEditing(null);
    if (from === to) return setEditing(null);
    // « client » → « Client » : même étiquette, mais le changement est voulu.
    if (!sameTag(from, to) && tags.some((t) => sameTag(t.label, to))) {
      notifyValidation("Cette étiquette existe déjà", {
        description: "Renommez-la autrement, ou supprimez l'une des deux.",
      });
      return;
    }
    setBusy(true);
    try {
      await pourChacune(holders(from), (c) =>
        update.mutateAsync({
          id: c.id,
          values: { tags: (c.tags ?? []).map((t) => (sameTag(t, from) ? to : t)) },
        }),
      );
      notifySuccess(`« ${from} » renommée en « ${to} »`);
      setEditing(null);
    } catch (err) {
      notifyError("Renommage impossible", { description: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    try {
      await pourChacune(holders(toDelete), (c) =>
        update.mutateAsync({
          id: c.id,
          values: { tags: (c.tags ?? []).filter((t) => !sameTag(t, toDelete)) },
        }),
      );
      notifySuccess(`Étiquette « ${toDelete} » supprimée`);
      setToDelete(null);
    } catch (err) {
      notifyError("Suppression impossible", { description: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Gérer les étiquettes</DialogTitle>
            <DialogDescription>
              Renommer ou supprimer une étiquette la met à jour sur tous les contacts concernés.
            </DialogDescription>
          </DialogHeader>

          {tags.length === 0 ? (
            <EmptyInline
              icon={Tag}
              title="Aucune étiquette pour l'instant"
              description="Ajoutez-en depuis la fiche d'un contact."
            />
          ) : (
            <ul className="space-y-1">
              {tags.map((t) => (
                <li key={t.label} className="flex items-center gap-2 rounded-xl px-2 py-1.5">
                  {editing === t.label ? (
                    <>
                      <Input
                        autoFocus
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            rename(t.label);
                          }
                          if (e.key === "Escape") setEditing(null);
                        }}
                        className="h-8"
                        aria-label={`Nouveau nom pour ${t.label}`}
                      />
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-8 shrink-0"
                        aria-label="Valider"
                        disabled={busy}
                        onClick={() => rename(t.label)}
                      >
                        <Check className="size-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-8 shrink-0"
                        aria-label="Annuler"
                        onClick={() => setEditing(null)}
                      >
                        <X className="size-4" />
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="inline-flex items-center rounded-full bg-primary/15 px-2.5 py-1 text-xs font-semibold text-primary">
                        {t.label}
                      </span>
                      <span className="flex-1 text-xs tabular-nums text-muted-foreground">
                        {t.count} contact{t.count > 1 ? "s" : ""}
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-8 shrink-0"
                        aria-label={`Renommer ${t.label}`}
                        disabled={busy}
                        onClick={() => {
                          setEditing(t.label);
                          setDraft(t.label);
                        }}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-8 shrink-0"
                        aria-label={`Supprimer ${t.label}`}
                        disabled={busy}
                        onClick={() => setToDelete(t.label)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(v) => !v && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer l'étiquette « {toDelete} » ?</AlertDialogTitle>
            <AlertDialogDescription>
              Elle sera retirée de {toDelete ? holders(toDelete).length : 0} contact
              {toDelete && holders(toDelete).length > 1 ? "s" : ""}. Les contacts eux-mêmes sont
              conservés.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Supprimer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
