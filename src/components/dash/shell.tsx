import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionary";
import type { SessionUser } from "@/server/auth/session";
import { SiteFooter, SiteHeader } from "../site-header";

const tabs = ["overview", "appointments", "services", "team", "settings", "analytics"] as const;

export function DashShell({ locale, t, user, active, q = "", businessName, children }: {
  locale: Locale; t: Dictionary; user: SessionUser; active: (typeof tabs)[number]; q?: string; businessName?: string; children: React.ReactNode;
}) {
  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} switchPath={`/dashboard${active === "overview" ? "" : "/" + active}`} />
      <div className="mx-auto max-w-6xl px-4 py-6">
        <h1 className="text-2xl font-extrabold">{t.dash.title}{businessName ? <span className="text-muted"> · {businessName}</span> : null}</h1>
        <nav className="mt-4 flex gap-1 overflow-x-auto border-b border-border" aria-label={t.dash.title}>
          {tabs.map((k) => (
            <Link key={k} href={`/${locale}/dashboard${k === "overview" ? "" : "/" + k}${q}`} aria-current={active === k ? "page" : undefined}
              className={`whitespace-nowrap px-4 py-2 text-sm font-semibold ${active === k ? "border-b-2 border-accent text-accent" : "text-muted hover:text-foreground"}`}>
              {t.dash[k]}
            </Link>
          ))}
        </nav>
        <main className="mt-6 space-y-6">{children}</main>
      </div>
      <SiteFooter t={t} />
    </>
  );
}
