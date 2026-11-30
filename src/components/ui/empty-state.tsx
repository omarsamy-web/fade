import { cn } from "@/lib/cn";
import type { ReactNode } from "react";

export function EmptyState({ title, hint, action, className }: { title: string; hint?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border px-6 py-10 text-center", className)}>
      <span aria-hidden className="grid size-12 place-items-center rounded-full bg-accent/15 text-xl text-accent-strong">✂</span>
      <p className="font-semibold">{title}</p>
      {hint && <p className="max-w-sm text-sm text-muted">{hint}</p>}
      {action}
    </div>
  );
}
