import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionary";
import type { SessionUser } from "@/server/auth/session";
import { SiteFooter, SiteHeader } from "../site-header";

const tabs = ["overview", "users", "businesses", "catalog", "moderation", "coupons", "finance", "audit"] as const;
export type AdminTab = (typeof tabs)[number];

export function AdminShell({ locale, t, user, active, children }: { locale: Locale; t: Dictionary; user: SessionUser; active: AdminTab; children: React.ReactNode }) {
  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} switchPath={`/admin${active === "overview" ? "" : "/" + active}`} />
      <div className="mx-auto max-w-6xl px-4 py-6">
        <h1 className="text-2xl font-extrabold">{t.admin.title}</h1>
        <nav className="mt-4 flex gap-1 overflow-x-auto border-b border-border" aria-label={t.admin.title}>
          {tabs.map((k) => (
            <Link key={k} href={`/${locale}/admin${k === "overview" ? "" : "/" + k}`} aria-current={active === k ? "page" : undefined}
              className={`whitespace-nowrap px-4 py-2 text-sm font-semibold ${active === k ? "border-b-2 border-accent text-accent" : "text-muted hover:text-foreground"}`}>{t.admin[k]}</Link>
          ))}
        </nav>
        <main className="mt-6 space-y-6">{children}</main>
      </div>
      <SiteFooter t={t} />
    </>
  );
}

export function Pager({ href, page, hasNext, t }: { href: (p: number) => string; page: number; hasNext: boolean; t: Dictionary }) {
  return (
    <nav className="flex items-center justify-center gap-4" aria-label="pagination">
      {page > 1 ? <Link href={href(page - 1)} className="font-semibold text-accent">{t.admin.prev}</Link> : <span className="text-muted">{t.admin.prev}</span>}
      <span>{page}</span>
      {hasNext ? <Link href={href(page + 1)} className="font-semibold text-accent">{t.admin.next}</Link> : <span className="text-muted">{t.admin.next}</span>}
    </nav>
  );
}
