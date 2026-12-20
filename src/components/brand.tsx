import { cn } from "@/lib/utils";

/**
 * Identité de marque OCRM — source unique du logo.
 *
 * Le symbole : trois arcs empilés, s'élargissant vers le bas.
 * Des plans qui se succèdent, comme une profondeur de champ — la vue
 * d'ensemble que promet le nom.
 *
 * Ce tracé a été dessiné pour le nom précédent, où il figurait des sillons.
 * Il reste lisible comme une mise au point, mais il n'est plus dérivé du nom :
 * à revoir si l'on veut un symbole qui découle vraiment d'« OCRM ».
 *
 * Le glyphe utilise `currentColor` : il prend la couleur du texte parent,
 * ce qui le rend utilisable sur n'importe quel fond sans variante d'asset.
 */
/**
 * Les trois arcs du symbole, du plus haut au plus large.
 *
 * Exposés séparément pour qui a besoin de les traiter un par un — les dessiner
 * l'un après l'autre, ou les écarter en profondeur — sans recopier les tracés.
 */
export const ARCS_LOGO = ["M10 8Q16 12.5 22 8", "M7 15Q16 21 25 15", "M4 22Q16 30 28 22"];

export function LogoMark({ className }: { className?: string | undefined }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden
      className={cn("size-5", className)}
      xmlns="http://www.w3.org/2000/svg"
    >
      <g stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
        {ARCS_LOGO.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}

const TILE_SIZES = {
  sm: { box: "size-9 rounded-xl", glyph: "size-[18px]" },
  md: { box: "size-10 rounded-2xl", glyph: "size-5" },
  lg: { box: "size-12 rounded-2xl", glyph: "size-6" },
} as const;

/** Le symbole dans sa tuile dégradée — usage principal de la marque. */
export function LogoTile({
  size = "md",
  className,
}: {
  size?: keyof typeof TILE_SIZES;
  className?: string | undefined;
}) {
  const s = TILE_SIZES[size];
  return (
    <span
      className={cn(
        "gradient-accent flex shrink-0 items-center justify-center text-primary-foreground",
        s.box,
        className,
      )}
    >
      <LogoMark className={s.glyph} />
    </span>
  );
}

/** Le nom, dans la typo d'affichage, chasse resserrée. */
export function Wordmark({ className }: { className?: string | undefined }) {
  return (
    <span className={cn("font-display text-xl font-bold tracking-[-0.03em]", className)}>OCRM</span>
  );
}

/**
 * Mention « Bêta », posée à côté du nom tant que l'application n'a pas de
 * version stable : à retirer ici le jour de la 1.0.
 */
export function BetaBadge({ className }: { className?: string | undefined }) {
  return (
    <span
      title="Version bêta : l'application peut encore évoluer et comporter des défauts."
      className={cn(
        "rounded-full bg-primary/12 px-1.5 py-0.5 text-[10px] font-semibold uppercase leading-none tracking-wider text-primary",
        className,
      )}
    >
      Bêta
    </span>
  );
}

/** Verrouillage symbole + nom. C'est ce qu'on pose dans l'app. */
export function Logo({
  size = "md",
  className,
  wordmarkClassName,
}: {
  size?: keyof typeof TILE_SIZES;
  className?: string;
  wordmarkClassName?: string;
}) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoTile size={size} />
      <Wordmark className={wordmarkClassName} />
      <BetaBadge />
    </span>
  );
}
