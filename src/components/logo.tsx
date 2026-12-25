import { cn } from "@/lib/cn";

/** The Fade "F" mark: F in the text color with an accent blade swoosh on the lower left. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden className={cn("h-8 w-8 shrink-0 text-foreground", className)}>
      <path fill="currentColor" d="M27 6h33l-5.500 11H26c-4 0-7 3.500-7 8v2h27l-5 10H19v6.500l-8 4.500V31C11 17.500 17 8 27 6Z" />
      <path fill="var(--accent)" d="M19 49.500c0 6.500-5 11.500-14 12.500 0-8.500 5.500-13.500 14-12.500Z" />
    </svg>
  );
}

/** Wordmark as in the mobile app: the brand name in heavy orange. */
export function Logo({ name, className }: { name: string; className?: string }) {
  return <span className={cn("text-2xl font-black text-accent", className)}>{name}</span>;
}
