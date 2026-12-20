import { useMemo, useRef, useState } from "react";
import { X } from "lucide-react";

import { normalizeTag, sameTag } from "@/lib/tags";
import { cn } from "@/lib/utils";

/**
 * Saisie d'étiquettes sous forme de pastilles.
 *
 * Remplace le champ texte à virgules : les étiquettes déjà utilisées sont
 * proposées à la frappe, ce qui évite de créer « Fidele » à côté de « fidèle ».
 * La comparaison est insensible à la casse, mais l'orthographe existante est
 * réutilisée telle quelle pour ne pas fragmenter le vocabulaire.
 */
export function TagInput({
  value,
  onChange,
  suggestions = [],
  id,
  placeholder = "Ajouter une étiquette…",
}: {
  value: string[];
  onChange: (next: string[]) => void;
  suggestions?: string[];
  id?: string;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState("");
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const available = useMemo(() => {
    const q = draft.trim().toLocaleLowerCase("fr");
    return suggestions
      .filter((s) => !value.some((v) => sameTag(v, s)))
      .filter((s) => !q || s.toLocaleLowerCase("fr").includes(q))
      .slice(0, 8);
  }, [suggestions, value, draft]);

  function add(raw: string) {
    const tag = normalizeTag(raw);
    if (!tag) return;
    if (value.some((v) => sameTag(v, tag))) {
      setDraft("");
      return;
    }
    // Si l'étiquette existe déjà ailleurs, on adopte son orthographe.
    const known = suggestions.find((s) => sameTag(s, tag));
    onChange([...value, known ?? tag]);
    setDraft("");
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === "," || e.key === "Tab") {
      if (draft.trim()) {
        e.preventDefault();
        add(draft);
      }
      return;
    }
    if (e.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  }

  const exactExists = suggestions.some((s) => sameTag(s, draft));

  return (
    <div className="space-y-2">
      <div
        className={cn(
          "flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl bg-input px-2 py-1.5 transition-shadow",
          focused && "ring-2 ring-ring",
        )}
        onClick={() => inputRef.current?.focus()}
      >
        {value.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-full bg-primary/15 py-1 pl-2.5 pr-1 text-xs font-semibold text-primary"
          >
            {tag}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange(value.filter((v) => v !== tag));
              }}
              aria-label={`Retirer l'étiquette ${tag}`}
              className="rounded-full p-0.5 transition-colors hover:bg-primary/25"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            if (draft.trim()) add(draft);
          }}
          placeholder={value.length ? "" : placeholder}
          className="min-w-32 flex-1 bg-transparent px-1.5 py-1 text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>

      {focused && (available.length > 0 || (draft.trim() && !exactExists)) && (
        <div className="flex flex-wrap gap-1.5">
          {draft.trim() && !exactExists && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => add(draft)}
              className="rounded-full border border-dashed border-primary px-2.5 py-1 text-xs font-semibold text-primary"
            >
              Créer « {normalizeTag(draft)} »
            </button>
          )}
          {available.map((s) => (
            <button
              key={s}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => add(s)}
              className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
