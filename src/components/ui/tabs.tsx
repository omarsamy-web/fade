import Link from "next/link";
import { cn } from "@/lib/cn";

export type TabItem = { key: string; href: string; label: string };

/** Link-based tab bar (server-friendly). Scrolls horizontally on narrow screens. */
export function Tabs({ items, active, label, className, sidebar }: { items: TabItem[]; active: string; label: string; className?: string; sidebar?: boolean }) {
  return (
    <nav aria-label={label} className={cn("flex gap-1 overflow-x-auto border-b border-border [scrollbar-width:thin]", sidebar && "lg:flex-col lg:overflow-visible lg:border-b-0", className)}>
      {items.map((it) => (
        <Link key={it.key} href={it.href} aria-current={active === it.key ? "page" : undefined}
          className={cn("whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold transition",
            sidebar && "lg:rounded-xl lg:border-b-0 lg:py-2.5",
            active === it.key ? cn("border-accent text-accent-strong", sidebar && "lg:bg-accent/15") : cn("border-transparent text-muted hover:text-foreground", sidebar && "lg:hover:bg-border/60"))}>
          {it.label}
        </Link>
      ))}
    </nav>
  );
}
