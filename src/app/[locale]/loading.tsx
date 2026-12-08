import { LogoMark } from "@/components/logo";

/** Splash shown while a page streams in. */
export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background">
      <LogoMark className="h-20 w-20 animate-pulse" />
      <span className="text-xs tracking-[0.35em] text-accent uppercase">Book • Cut • Look Great</span>
    </div>
  );
}
