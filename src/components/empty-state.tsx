import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="card-soft relative isolate flex flex-col items-center justify-center overflow-hidden px-6 py-16 text-center">
      {/* Même nappe lumineuse que les héros : un état vide reste un écran de
          la marque, pas une zone morte. */}
      <div aria-hidden className="aurora-field inset-x-0 -bottom-24 h-56 opacity-30" />
      <div className="relative flex flex-col items-center">
        <div className="mb-5 grid size-20 place-items-center rounded-full bg-primary/10 text-primary">
          <span className="gradient-accent grid size-12 place-items-center rounded-full text-primary-foreground">
            <Icon className="size-6" />
          </span>
        </div>
        <h3 className="hero-title text-lg">{title}</h3>
        <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{description}</p>
        {children ? (
          <div className="mt-6 flex flex-wrap justify-center gap-2">{children}</div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Version compacte, pour un vide à l'intérieur d'une carte ou d'un panneau.
 *
 * Même vocabulaire visuel que `EmptyState` — pastille en dégradé, nappe
 * lumineuse — mais à une échelle qui n'écrase pas la carte qui l'accueille.
 */
export function EmptyInline({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="relative isolate flex flex-col items-center justify-center overflow-hidden px-4 py-10 text-center">
      <div aria-hidden className="aurora-field inset-x-0 -bottom-16 h-32 opacity-20" />
      <div className="relative flex flex-col items-center">
        <div className="mb-3 grid size-14 place-items-center rounded-full bg-primary/10 text-primary">
          <span className="gradient-accent grid size-9 place-items-center rounded-full text-primary-foreground">
            <Icon className="size-4" />
          </span>
        </div>
        <p className="text-sm font-semibold">{title}</p>
        {description ? (
          <p className="mt-1 max-w-xs text-sm text-muted-foreground">{description}</p>
        ) : null}
        {children ? (
          <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>
        ) : null}
      </div>
    </div>
  );
}
