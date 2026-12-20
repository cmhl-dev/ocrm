import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      toastOptions={{
        classNames: {
          // Même langage que les cartes : surface sombre, filet lumineux d'un
          // pixel, rayon généreux — plutôt qu'une bordure franche.
          toast:
            "group toast card-soft group-[.toaster]:bg-popover/95 group-[.toaster]:text-popover-foreground group-[.toaster]:border-0 group-[.toaster]:rounded-2xl group-[.toaster]:backdrop-blur-xl group-[.toaster]:gap-3",
          title:
            "group-[.toast]:font-display group-[.toast]:font-semibold group-[.toast]:tracking-[-0.02em]",
          description: "group-[.toast]:text-muted-foreground",
          icon: "group-[.toast]:text-primary",
          success: "group-[.toaster]:ring-1 group-[.toaster]:ring-success/30",
          error: "group-[.toaster]:ring-1 group-[.toaster]:ring-destructive/35",
          warning: "group-[.toaster]:ring-1 group-[.toaster]:ring-warning/35",
          info: "group-[.toaster]:ring-1 group-[.toaster]:ring-primary/30",
          actionButton:
            "group-[.toast]:gradient-accent group-[.toast]:rounded-full group-[.toast]:text-primary-foreground",
          cancelButton:
            "group-[.toast]:bg-secondary/70 group-[.toast]:rounded-full group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
