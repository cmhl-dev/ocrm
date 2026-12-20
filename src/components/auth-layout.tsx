import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Logo } from "@/components/brand";

export function AuthLayout({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-12">
      <div
        aria-hidden
        className="aurora -top-40 left-1/2 size-[38rem] -translate-x-1/2 opacity-40"
      />
      <div aria-hidden className="aurora-field inset-x-0 bottom-0 h-[24rem]" />
      <div className="relative w-full max-w-md">
        <Link to="/" className="mb-8 flex justify-center" aria-label="OCRM, accueil">
          <Logo size="lg" wordmarkClassName="text-2xl" />
        </Link>

        <div className="card-soft p-7 md:p-8">
          <h1 className="hero-title text-2xl">{title}</h1>
          <p className="mt-1.5 mb-7 text-sm text-muted-foreground">{description}</p>
          {children}
        </div>

        {footer ? (
          <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>
        ) : null}
      </div>
    </div>
  );
}
