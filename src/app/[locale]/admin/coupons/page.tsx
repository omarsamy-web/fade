import { formatDateTime } from "@/lib/format";
import { db } from "@/server/db";
import { adminPage } from "@/server/admin-page";
import { AdminShell } from "@/components/dash/admin-shell";
import { ActionButton, JsonForm } from "@/components/dash/forms";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Coupons", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function CouponsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t, user } = await adminPage(params);
  const coupons = await db.coupon.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  const err = t.common.error;
  return (
    <AdminShell locale={locale} t={t} user={user} active="coupons">
      <Card className="p-5"><h2 className="mb-3 font-bold">{t.admin.newCoupon}</h2>
        <JsonForm url="/api/admin/coupons" submitLabel={t.dash.add} savedLabel={t.dash.saved} errorLabel={err} reset fields={[
          { name: "code", label: t.admin.code, type: "text", required: true },
          { name: "kind", label: t.admin.type, type: "select", options: [{ value: "PERCENT", label: t.admin.percent }, { value: "FIXED", label: t.admin.fixed }] },
          { name: "value", label: t.admin.value, type: "number", step: 0.5, required: true },
          { name: "maxUses", label: t.admin.maxUses, type: "number", nullable: true },
          { name: "startsAt", label: t.admin.starts, type: "datetime-local" }, { name: "endsAt", label: t.admin.ends, type: "datetime-local" },
        ]} /></Card>
      <Card className="divide-y divide-border">
        {coupons.length === 0 && <p className="p-4 text-muted">{t.common.empty}</p>}
        {coupons.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
            <div><p className="font-bold" dir="ltr">{c.code} <Badge tone={c.isActive ? "success" : "danger"}>{c.isActive ? t.dash.active : "off"}</Badge></p>
              <p className="text-sm text-muted">{c.kind === "PERCENT" ? `${Number(c.value)}%` : `${Number(c.value)} EGP`} · {c.usedCount}/{c.maxUses ?? "∞"} {t.admin.used}{c.endsAt ? ` · → ${formatDateTime(c.endsAt, locale)}` : ""}</p></div>
            <div className="flex gap-2">
              <ActionButton url={`/api/admin/coupons/${c.id}`} patch body={{ isActive: !c.isActive }} label={c.isActive ? t.admin.suspend : t.admin.activate} errorLabel={err} />
              <ActionButton url={`/api/admin/coupons/${c.id}`} method="DELETE" label={t.dash.delete} variant="ghost" errorLabel={err} confirmLabel={`${t.dash.delete}?`} />
            </div>
          </div>
        ))}
      </Card>
    </AdminShell>
  );
}
