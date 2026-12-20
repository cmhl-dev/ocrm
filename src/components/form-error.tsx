import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Message d'erreur en ligne (formulaires, dialogues) : même langage visuel
 * que les toasts — surface teintée, filet lumineux, rayon généreux.
 */
export function FormError({
  children,
  className,
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  if (!children) return null;
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-2.5 rounded-2xl bg-destructive/10 px-3.5 py-3 text-sm font-medium text-destructive ring-1 ring-destructive/25 backdrop-blur-sm",
        className,
      )}
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0">{children}</span>
    </div>
  );
}
