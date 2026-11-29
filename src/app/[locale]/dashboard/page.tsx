import { loc } from "@/i18n/loc";
import { formatDateTime, formatEGP } from "@/lib/format";
import { dashPage } from "@/server/dash-page";
import { overview } from "@/server/services/business-admin";
import { db } from "@/server/db";
import { JsonForm } from "@/components/dash/forms";
import { DashShell } from "@/components/dash/shell";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Dashboard", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Overview({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ businessId?: string }> }) {
  const { businessId } = await searchParams;
  const { locale, t, user, business, q } = await dashPage(params, businessId);
  if (!business && user.role === "OWNER") {
    const areas = await db.area.findMany({ include: { city: true }, orderBy: { nameEn: "asc" } });
    return (
      <DashShell locale={locale} t={t} user={user} active="overview">
        <Card className="space-y-3 p-5">
          <h2 className="text-xl font-bold">{t.admin.registerBusiness}</h2>
          <p className="text-muted">{t.admin.registerIntro}</p>
          <JsonForm url="/api/businesses" submitLabel={t.dash.add} savedLabel={t.dash.saved} errorLabel={t.common.error} fields={[
            { name: "type", label: t.admin.shopType, type: "select", options: [{ value: "SHOP", label: t.admin.SHOP }, { value: "INDEPENDENT", label: t.admin.INDEPENDENT }] },
            { name: "nameAr", label: t.dash.nameAr, type: "text", required: true }, { name: "nameEn", label: t.dash.nameEn, type: "text", required: true },
            { name: "phone", label: t.dash.phone, type: "tel", required: true },
            { name: "areaId", label: t.dash.area, type: "select", options: areas.map((a) => ({ value: a.id, label: `${loc(a, "name", locale)} — ${loc(a.city, "name", locale)}` })) },
            { name: "address", label: t.dash.address, type: "text", required: true },
          ]} />
        </Card>
      </DashShell>
    );
  }
  if (!business) return <DashShell locale={locale} t={t} user={user} active="overview"><p>{t.dash.noBusiness}</p></DashShell>;
  const o = await overview(business.id);
  const stat = (label: string, value: string) => <Card className="p-4"><p className="text-sm text-muted">{label}</p><p className="mt-1 text-2xl font-extrabold">{value}</p></Card>;
  return (
    <DashShell locale={locale} t={t} user={user} active="overview" q={q} businessName={loc(business, "name", locale)}>
      {business.verification !== "APPROVED" && <p role="status" className="rounded-xl bg-accent/15 p-4 font-semibold">{t.admin.pendingNotice}</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stat(t.dash.todays, String(o.todays.length))}
        {stat(t.dash.totalBookings, String(o.totalBookings))}
        {stat(t.dash.revenue, formatEGP(o.revenue, locale))}
        {stat(t.dash.upcoming, String(o.upcoming))}
        {stat(t.dash.completed, String(o.completedCount))}
        {stat(t.dash.cancelRate, `${Math.round(o.cancellationRate * 100)}%`)}
        {stat(`${t.dash.thisMonth}`, `${formatEGP(o.month.revenue, locale)} · ${o.month.bookings} ${t.dash.bookings}`)}
        {stat(`${t.dash.lastMonth}`, `${formatEGP(o.prevMonth.revenue, locale)} · ${o.prevMonth.bookings} ${t.dash.bookings}`)}
      </div>
      <Card className="p-5">
        <h2 className="mb-3 font-bold">{t.dash.todays}</h2>
        {o.todays.length ? (
          <ul className="divide-y divide-border">
            {o.todays.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><b>{formatDateTime(a.startAt, locale)}</b> · {a.customerName} · {loc(a.barber, "name", locale)}</span>
                <Badge tone={a.status === "COMPLETED" ? "success" : a.status === "NO_SHOW" ? "danger" : "accent"}>{t.book.status[a.status]}</Badge>
              </li>
            ))}
          </ul>
        ) : <p className="text-muted">{t.dash.none}</p>}
      </Card>
    </DashShell>
  );
}
