import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionary";
import type { SessionUser } from "@/server/auth/session";
import { Logo } from "./logo";
import { LogoutButton } from "./logout-button";

export function SiteHeader({ locale, t, user, switchPath = "" }: { locale: Locale; t: Dictionary; user: SessionUser | null; switchPath?: string }) {
  const other = locale === "ar" ? "en" : "ar";
  return (
    <header className="sticky top-0 z-30 bg-background/90 text-foreground backdrop-blur border-b border-border">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href={`/${locale}`} aria-label={t.brand}><Logo name={t.brand} /></Link>
        <nav className="flex items-center gap-3 text-sm md:gap-5">
          <Link href={`/${locale}/explore`} className="hidden sm:inline">{t.nav.explore}</Link>
          <Link href={`/${locale}/register?owner=1`} className="hidden md:inline">{t.nav.forBarbers}</Link>
          <Link href={`/${other}${switchPath}`} hrefLang={other}>{t.nav.language}</Link>
          {user ? (
            <>
              {(user.role === "OWNER" || user.role === "ADMIN") && <Link href={`/${locale}/dashboard`}>{t.dash.title}</Link>}
              {user.role === "ADMIN" && <Link href={`/${locale}/admin`}>{t.admin.title}</Link>}
              <Link href={`/${locale}/account`} className="font-semibold text-accent">{t.nav.account}</Link>
              <LogoutButton label={t.nav.logout} locale={locale} />
            </>
          ) : (
            <Link href={`/${locale}/login`} className="rounded-lg bg-accent px-3 py-1.5 font-semibold text-accent-foreground">{t.nav.signIn}</Link>
          )}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter({ t }: { t: Dictionary }) {
  return (
    <footer className="mt-20 bg-charcoal px-4 py-8 text-center text-sm text-white/60">
      © {new Date().getFullYear()} {t.brand} · <span dir="ltr">{t.tagline}</span>
    </footer>
  );
}
