import { Pagination } from "@/components/ui/pagination";
import { Tabs } from "@/components/ui/tabs";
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
        <h1 className="text-2xl font-extrabold md:text-3xl">{t.admin.title}</h1>
        <div className="mt-4 lg:mt-6 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
          <Tabs sidebar active={active} label={t.admin.title} className="lg:self-start" items={tabs.map((k) => ({ key: k, href: `/${locale}/admin${k === "overview" ? "" : "/" + k}`, label: t.admin[k] }))} />
          <main className="mt-6 min-w-0 space-y-6 lg:mt-0">{children}</main>
        </div>
      </div>
      <SiteFooter t={t} />
    </>
  );
}

export function Pager({ href, page, hasNext, t }: { href: (p: number) => string; page: number; hasNext: boolean; t: Dictionary }) {
  return <Pagination href={href} page={page} hasNext={hasNext} prev={t.admin.prev} next={t.admin.next} />;
}
