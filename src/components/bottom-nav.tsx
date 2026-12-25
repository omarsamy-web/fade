"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@/i18n/config";

const icons = {
  home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9Z",
  explore: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm10 2-4.3-4.3",
  bookings: "M8 2v4M16 2v4M3 9h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z",
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9a8 8 0 0 1 16 0",
} as const;

/** Customer bottom navigation (mobile only): Home, Explore, Bookings, Profile (same tabs as the mobile app). */
export function BottomNav({ locale, labels }: { locale: Locale; labels: Record<keyof typeof icons, string> }) {
  const path = usePathname() ?? "";
  if (/\/(dashboard|admin|login|register|pay)(\/|$)/.test(path)) return null;
  const items: [keyof typeof icons, string][] = [
    ["home", `/${locale}`], ["explore", `/${locale}/explore`], ["bookings", `/${locale}/account#bookings`], ["profile", `/${locale}/account#profile`],
  ];
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-border bg-background/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      {items.map(([k, href]) => {
        const active = k === "home" ? path === `/${locale}` : k === "explore" && path === `/${locale}/explore`;
        return (
          <Link key={k} href={href} aria-current={active ? "page" : undefined} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${active ? "text-accent" : "text-muted"}`}>
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={icons[k]} /></svg>
            {labels[k]}
          </Link>
        );
      })}
    </nav>
  );
}
