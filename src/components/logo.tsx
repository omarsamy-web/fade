import { cn } from "@/lib/cn";

/** The Fade "F" mark: cream F with a gold-beige blade swoosh on the lower left. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden className={cn("h-8 w-8 shrink-0", className)}>
      <path fill="#F8F8F8" d="M27 6h33l-5.500 11H26c-4 0-7 3.500-7 8v2h27l-5 10H19v6.500l-8 4.500V31C11 17.500 17 8 27 6Z" />
      <path fill="#D4AF7C" d="M19 49.500c0 6.500-5 11.500-14 12.500 0-8.500 5.500-13.500 14-12.500Z" />
    </svg>
  );
}

export function Logo({ name, className, markClassName }: { name: string; className?: string; markClassName?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-2xl font-extrabold tracking-tight text-foreground", className)}>
      <LogoMark className={markClassName} />
      <span aria-hidden className="h-6 w-px bg-accent/40" />
      <span>{name}</span>
    </span>
  );
}
