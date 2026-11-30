import { formatDateTime } from "@/lib/format";
import { adminPage } from "@/server/admin-page";
import { PAGE, listAuditLogs } from "@/server/services/admin";
import { AdminShell, Pager } from "@/components/dash/admin-shell";
import { Card } from "@/components/ui/card";
import { controlClass } from "@/components/ui/control";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export const metadata = { title: "Audit log", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AuditPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ action?: string; page?: string }> }) {
  const { locale, t, user } = await adminPage(params);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const rows = await listAuditLogs({ action: sp.action?.slice(0, 40), page });
  return (
    <AdminShell locale={locale} t={t} user={user} active="audit">
      <form className="flex gap-2" method="get"><input name="action" defaultValue={sp.action} placeholder={t.admin.action} className={cn(controlClass, "w-auto")} /><button className={buttonClass("secondary", "sm")}>OK</button></form>
      <Card className="divide-y divide-border">
        {rows.length === 0 && <p className="p-4 text-muted">{t.common.empty}</p>}
        {rows.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
            <span><b dir="ltr">{r.action}</b> · {r.entity} <span className="text-muted" dir="ltr">{r.entityId}</span></span>
            <span className="text-muted">{r.actor?.name ?? "system"} · {formatDateTime(r.createdAt, locale)}</span>
          </div>
        ))}
      </Card>
      <Pager href={(p) => `/${locale}/admin/audit?${new URLSearchParams({ ...(sp.action ? { action: sp.action } : {}), page: String(p) })}`} page={page} hasNext={rows.length === PAGE} t={t} />
    </AdminShell>
  );
}
