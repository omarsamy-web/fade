import Link from "next/link";
import { Tabs } from "@/components/ui/tabs";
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
        {user.role === "ADMIN" && <Link href={`/${locale}/admin/businesses?v=ALL`} className="mb-2 inline-block text-sm font-semibold text-accent-strong">← {t.admin.backToAdmin}</Link>}
        <h1 className="text-2xl font-extrabold md:text-3xl">{t.dash.title}{businessName ? <span className="text-muted"> · {businessName}</span> : null}</h1>
        <div className="mt-4 lg:mt-6 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
          <Tabs sidebar active={active} label={t.dash.title} className="lg:self-start" items={tabs.map((k) => ({ key: k, href: `/${locale}/dashboard${k === "overview" ? "" : "/" + k}${q}`, label: t.dash[k] }))} />
          <main className="mt-6 min-w-0 space-y-6 lg:mt-0">{children}</main>
        </div>
      </div>
      <SiteFooter t={t} />
    </>
  );
}
