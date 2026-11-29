import { loc } from "@/i18n/loc";
import { formatEGP } from "@/lib/format";
import { dashPage } from "@/server/dash-page";
import { analytics } from "@/server/services/business-admin";
import { DashShell } from "@/components/dash/shell";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Analytics", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AnalyticsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ businessId?: string }> }) {
  const { businessId } = await searchParams;
  const { locale, t, user, business, q } = await dashPage(params, businessId);
  if (!business) return <DashShell locale={locale} t={t} user={user} active="analytics"><p>{t.dash.noBusiness}</p></DashShell>;
  const a = await analytics(business.id, 30);
  const maxRev = Math.max(1, ...a.daily.map((d) => d.revenue));
  const maxBk = Math.max(1, ...a.daily.map((d) => d.bookings));
  return (
    <DashShell locale={locale} t={t} user={user} active="analytics" q={q} businessName={loc(business, "name", locale)}>
      <p className="text-muted">{t.dash.last30} · {t.dash.revenue}: <b>{formatEGP(a.revenue, locale)}</b> · {t.dash.cancelRate}: <b>{Math.round(a.cancellationRate * 100)}%</b></p>
      <Card className="p-5"><h2 className="mb-3 font-bold">{t.dash.revenueDaily}</h2>
        {a.daily.length ? <div className="flex h-40 items-end gap-1" role="img" aria-label={t.dash.revenueDaily}>{a.daily.map((d) => <div key={d.date} title={`${d.date}: ${formatEGP(d.revenue, locale)}`} className="flex-1 rounded-t bg-accent" style={{ height: `${Math.max(3, (d.revenue / maxRev) * 100)}%` }} />)}</div> : <p className="text-muted">{t.common.empty}</p>}</Card>
      <Card className="p-5"><h2 className="mb-3 font-bold">{t.dash.trend}</h2>
        {a.daily.length ? <div className="flex h-24 items-end gap-1" role="img" aria-label={t.dash.trend}>{a.daily.map((d) => <div key={d.date} title={`${d.date}: ${d.bookings}`} className="flex-1 rounded-t bg-charcoal dark:bg-muted" style={{ height: `${Math.max(4, (d.bookings / maxBk) * 100)}%` }} />)}</div> : <p className="text-muted">{t.common.empty}</p>}</Card>
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="p-5"><h2 className="mb-3 font-bold">{t.dash.popular}</h2>{a.popularServices.length ? <ol className="space-y-1">{a.popularServices.map((s) => <li key={s.name} className="flex justify-between"><span>{s.name}</span><b>{s.count}</b></li>)}</ol> : <p className="text-muted">{t.dash.none}</p>}</Card>
        <Card className="p-5"><h2 className="mb-3 font-bold">{t.dash.bestBarbers}</h2>{a.barbers.length ? <ol className="space-y-1">{a.barbers.map((b) => <li key={b.name} className="flex justify-between"><span>{b.name}</span><b>{formatEGP(b.revenue, locale)} · {b.count}</b></li>)}</ol> : <p className="text-muted">{t.dash.none}</p>}</Card>
        <Card className="p-5"><h2 className="mb-3 font-bold">{t.dash.retention}</h2><p>{t.dash.returning}: <b>{a.retention.returning}</b> / {a.retention.customers} ({Math.round(a.retention.rate * 100)}%)</p></Card>
        <Card className="p-5"><h2 className="mb-3 font-bold">{t.dash.status}</h2><ul className="space-y-1">{Object.entries(a.statusCounts).map(([k, v]) => <li key={k} className="flex justify-between"><span>{t.book.status[k as keyof typeof t.book.status]}</span><b>{v}</b></li>)}</ul></Card>
      </div>
    </DashShell>
  );
}
