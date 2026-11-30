import Link from "next/link";
import type { AppointmentStatus } from "@prisma/client";
import { loc } from "@/i18n/loc";
import { formatDateTime, formatEGP } from "@/lib/format";
import { addDays, cairoToUtcMs, isDateStr, utcToCairoDate } from "@/lib/time";
import { db } from "@/server/db";
import { dashPage } from "@/server/dash-page";
import { listAppointments } from "@/server/services/business-admin";
import { ActionButton, JsonForm } from "@/components/dash/forms";
import { DashShell } from "@/components/dash/shell";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { selectClass } from "@/components/ui/control";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export const metadata = { title: "Appointments", robots: { index: false } };
export const dynamic = "force-dynamic";
const CHIP = "inline-flex h-10 items-center rounded-xl px-3.5 text-sm font-semibold transition";
const STATUSES: AppointmentStatus[] = ["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW"];

export default async function AppointmentsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ businessId?: string; date?: string; view?: string; barber?: string; status?: string }> }) {
  const sp = await searchParams;
  const { locale, t, user, business, q } = await dashPage(params, sp.businessId);
  if (!business) return <DashShell locale={locale} t={t} user={user} active="appointments"><p>{t.dash.noBusiness}</p></DashShell>;
  const today = utcToCairoDate(Date.now());
  const date = sp.date && isDateStr(sp.date) ? sp.date : today;
  const view = sp.view === "week" || sp.view === "month" ? sp.view : "day";
  // range in Cairo calendar days
  let startDate = date, endDate = addDays(date, 1);
  if (view === "week") { const wd = new Date(date + "T00:00:00Z").getUTCDay(); startDate = addDays(date, -wd); endDate = addDays(startDate, 7); }
  if (view === "month") { startDate = date.slice(0, 8) + "01"; const d = new Date(startDate + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + 1); endDate = d.toISOString().slice(0, 10); }
  const status = STATUSES.find((s) => s === sp.status);
  const [barbers, services, appts] = await Promise.all([
    db.barber.findMany({ where: { businessId: business.id, isActive: true }, orderBy: { createdAt: "asc" } }),
    db.service.findMany({ where: { businessId: business.id, isActive: true }, orderBy: { price: "asc" } }),
    listAppointments(business.id, { from: new Date(cairoToUtcMs(startDate, 0)), to: new Date(cairoToUtcMs(endDate, 0)), barberId: sp.barber || undefined, status }),
  ]);
  const byDay = new Map<string, typeof appts>();
  for (const a of appts) { const d = utcToCairoDate(a.startAt.getTime()); byDay.set(d, [...(byDay.get(d) ?? []), a]); }
  const link = (over: Record<string, string>) => {
    const p = new URLSearchParams({ date, view, ...(sp.barber ? { barber: sp.barber } : {}), ...(sp.status ? { status: sp.status } : {}), ...(sp.businessId ? { businessId: sp.businessId } : {}), ...over });
    return `/${locale}/dashboard/appointments?${p}`;
  };
  const step = view === "day" ? 1 : view === "week" ? 7 : 31;
  const act = (id: string, action: string, label: string, variant: "primary" | "secondary" | "danger" | "ghost" = "secondary") => (
    <ActionButton key={action} url={`/api/dashboard/appointments/${id}/status${q}`} body={{ action }} label={label} variant={variant} errorLabel={t.dash.conflict} confirmLabel={action === "reject" || action === "cancel" ? `${label}?` : undefined} />
  );
  const row = (a: (typeof appts)[number]) => (
    <li key={a.id} className="space-y-1 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span><b>{formatDateTime(a.startAt, locale)}</b> · {a.customerName} <span dir="ltr" className="text-sm text-muted">{a.customerPhone}</span></span>
        <span className="flex items-center gap-2"><Badge tone={a.status === "CANCELLED" || a.status === "NO_SHOW" ? "danger" : a.status === "COMPLETED" ? "success" : "accent"}>{t.book.status[a.status]}</Badge>{a.source === "WALK_IN" && <Badge>{t.dash.walkIn}</Badge>}<b>{formatEGP(Number(a.total), locale)}</b></span>
      </div>
      <p className="text-sm text-muted">{loc(a.barber, "name", locale)} · {a.items.map((i) => i.nameSnapshot).join(", ")}{a.notes ? ` · ${a.notes}` : ""}</p>
      <div className="flex flex-wrap gap-2">
        {a.status === "PENDING" && <>{act(a.id, "confirm", t.dash.confirm, "primary")}{act(a.id, "reject", t.dash.reject, "danger")}</>}
        {a.status === "CONFIRMED" && <>{act(a.id, "complete", t.dash.complete, "primary")}{act(a.id, "no_show", t.dash.noShow)}{act(a.id, "cancel", t.dash.cancel, "danger")}</>}
      </div>
    </li>
  );
  const nav = (
    <div className="flex flex-wrap items-center gap-2">
      {(["day", "week", "month"] as const).map((v) => <Link key={v} href={link({ view: v })} className={`${CHIP} ${view === v ? "bg-accent text-accent-foreground" : "bg-border/60 hover:bg-border"}`}>{t.dash[v]}</Link>)}
      <Link href={link({ date: addDays(date, -step) })} className={`${CHIP} bg-border/60 hover:bg-border`} aria-label="prev">‹</Link>
      <span className="font-semibold" dir="ltr">{startDate}{view !== "day" ? ` → ${addDays(endDate, -1)}` : ""}</span>
      <Link href={link({ date: addDays(date, step) })} className={`${CHIP} bg-border/60 hover:bg-border`} aria-label="next">›</Link>
      <Link href={link({ date: today })} className={`${CHIP} bg-border/60 hover:bg-border`}>{today}</Link>
    </div>
  );
  const days = [...Array(Math.round((Date.parse(endDate) - Date.parse(startDate)) / 86400000))].map((_, i) => addDays(startDate, i));
  return (
    <DashShell locale={locale} t={t} user={user} active="appointments" q={q} businessName={loc(business, "name", locale)}>
      {nav}
      <form className="flex flex-wrap gap-2" method="get">
        <input type="hidden" name="date" value={date} /><input type="hidden" name="view" value={view} />
        {sp.businessId && <input type="hidden" name="businessId" value={sp.businessId} />}
        <select name="barber" defaultValue={sp.barber ?? ""} className={cn(selectClass, "w-auto")}><option value="">{t.dash.allBarbers}</option>{barbers.map((b) => <option key={b.id} value={b.id}>{loc(b, "name", locale)}</option>)}</select>
        <select name="status" defaultValue={sp.status ?? ""} className={cn(selectClass, "w-auto")}><option value="">{t.dash.allStatuses}</option>{STATUSES.map((s) => <option key={s} value={s}>{t.book.status[s]}</option>)}</select>
        <button className={buttonClass("secondary", "sm")}>OK</button>
      </form>

      {view === "month" ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {days.map((d) => { const n = byDay.get(d)?.length ?? 0; return (
            <Link key={d} href={link({ date: d, view: "day" })} className={`rounded-xl border p-3 ${n ? "border-accent bg-accent/10" : "border-border"}`}><span dir="ltr" className="text-sm">{d.slice(5)}</span><b className="block text-xl">{n}</b></Link>
          ); })}
        </div>
      ) : view === "week" ? (
        <div className="grid gap-3 lg:grid-cols-7">
          {days.map((d) => (<Card key={d} className="p-3"><Link href={link({ date: d, view: "day" })} dir="ltr" className="font-bold">{d.slice(5)}</Link>
            <ul className="mt-2 space-y-1 text-sm">{(byDay.get(d) ?? []).map((a) => <li key={a.id}><Badge tone={a.status === "CANCELLED" ? "danger" : "accent"}>{new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" }).format(a.startAt)}</Badge> {a.customerName}</li>)}</ul></Card>))}
        </div>
      ) : (
        <Card className="p-4">{appts.length ? <ul className="divide-y divide-border">{appts.map(row)}</ul> : <EmptyState title={t.common.empty} />}</Card>
      )}

      <Card className="p-5">
        <h2 className="mb-3 font-bold">{t.dash.addWalkIn}</h2>
        <JsonForm url={`/api/dashboard/appointments${q}`} submitLabel={t.dash.add} savedLabel={t.dash.saved} errorLabel={t.dash.slotTaken} reset
          fields={[
            { name: "customerName", label: t.book.name, type: "text", required: true },
            { name: "customerPhone", label: t.book.phone, type: "tel", required: true },
            { name: "serviceId", label: t.dash.service, type: "select", options: services.map((s) => ({ value: s.id, label: loc(s, "name", locale) })) },
            { name: "barberId", label: t.dash.barber, type: "select", options: [{ value: "any", label: t.book.anyBarber }, ...barbers.map((b) => ({ value: b.id, label: loc(b, "name", locale) }))] },
            { name: "startAt", label: t.dash.pickTime, type: "datetime-local", required: true },
          ]}
          arrayField={{ from: "serviceId", to: "serviceIds" }} />
      </Card>
    </DashShell>
  );
}
