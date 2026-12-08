import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionary";
import type { SessionUser } from "@/server/auth/session";
import { Logo } from "./logo";
import { LogoutButton } from "./logout-button";

export function SiteHeader({ locale, t, user, switchPath = "" }: { locale: Locale; t: Dictionary; user: SessionUser | null; switchPath?: string }) {
  const other = locale === "ar" ? "en" : "ar";
  const staff = user?.role === "OWNER" || user?.role === "ADMIN";
  const link = "rounded-lg px-2 py-1.5 text-white/85 transition hover:text-white";
  const links = (
    <>
      {/* Owners and admins only ever see their own portal; customers and guests see the public site. */}
      {staff ? (
        <span className={`${link} font-semibold !text-accent`}>{user?.role === "ADMIN" ? t.admin.adminPortal : t.admin.ownerPortal}</span>
      ) : (
        <>
          <Link href={`/${locale}/explore`} className={link}>{t.nav.explore}</Link>
          {!user && <Link href={`/${locale}/register?owner=1`} className={link}>{t.nav.forBarbers}</Link>}
          {user && <Link href={`/${locale}/account`} className={`${link} font-semibold !text-accent`}>{t.nav.account}</Link>}
        </>
      )}
    </>
  );
  return (
    <header className="sticky top-0 z-30 bg-background/90 text-foreground backdrop-blur border-b border-border">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href={user?.role === "ADMIN" ? `/${locale}/admin` : user?.role === "OWNER" ? `/${locale}/dashboard` : `/${locale}`} aria-label={t.brand}><Logo name={t.brand} /></Link>
        <nav className="flex items-center gap-1 text-sm md:gap-2" aria-label={t.brand}>
          <div className="hidden items-center gap-1 md:flex">{links}</div>
          <Link href={`/${other}${switchPath}`} hrefLang={other} className={link}>{t.nav.language}</Link>
          {user ? (
            <span className="hidden md:inline"><LogoutButton label={t.nav.logout} locale={locale} /></span>
          ) : (
            <Link href={`/${locale}/login`} className="rounded-lg bg-accent px-3.5 py-2 font-semibold text-accent-foreground transition hover:brightness-110">{t.nav.signIn}</Link>
          )}
          <details className="group relative md:hidden">
            <summary aria-label={t.nav.menu} className="flex size-10 cursor-pointer list-none items-center justify-center rounded-lg hover:bg-white/10 [&::-webkit-details-marker]:hidden">
              <span aria-hidden className="text-xl leading-none group-open:hidden">☰</span>
              <span aria-hidden className="hidden text-xl leading-none group-open:inline">✕</span>
            </summary>
            <div className="absolute end-0 top-full mt-2 flex w-56 flex-col gap-1 rounded-2xl border border-white/10 bg-charcoal p-2 shadow-card">
              {links}
              {user && <div className="px-2 py-1.5"><LogoutButton label={t.nav.logout} locale={locale} /></div>}
            </div>
          </details>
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
