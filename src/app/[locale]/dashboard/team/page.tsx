import { loc } from "@/i18n/loc";
import { formatDateTime } from "@/lib/format";
import { db } from "@/server/db";
import { dashPage } from "@/server/dash-page";
import { ActionButton, JsonForm, ScheduleEditor, type Field } from "@/components/dash/forms";
import { DashShell } from "@/components/dash/shell";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Team", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function TeamPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ businessId?: string }> }) {
  const { businessId } = await searchParams;
  const { locale, t, user, business, q } = await dashPage(params, businessId);
  if (!business) return <DashShell locale={locale} t={t} user={user} active="team"><p>{t.dash.noBusiness}</p></DashShell>;
  const [barbers, services] = await Promise.all([
    db.barber.findMany({ where: { businessId: business.id }, include: { services: true, workingHours: true, breaks: true, daysOff: { where: { endAt: { gte: new Date() } }, orderBy: { startAt: "asc" } } }, orderBy: [{ isActive: "desc" }, { createdAt: "asc" }] }),
    db.service.findMany({ where: { businessId: business.id, isActive: true }, orderBy: { price: "asc" } }),
  ]);
  const svcOptions = services.map((s) => ({ value: s.id, label: loc(s, "name", locale) }));
  const fields = (b?: (typeof barbers)[number]): Field[] => [
    { name: "nameAr", label: t.dash.nameAr, type: "text", required: true, value: b?.nameAr },
    { name: "nameEn", label: t.dash.nameEn, type: "text", required: true, value: b?.nameEn },
    { name: "bioAr", label: t.dash.descAr, type: "textarea", nullable: true, value: b?.bioAr },
    { name: "bioEn", label: t.dash.descEn, type: "textarea", nullable: true, value: b?.bioEn },
    { name: "serviceIds", label: t.dash.assignServices, type: "multi", options: svcOptions, value: b?.services.map((s) => s.serviceId) ?? [] },
    ...(b ? [{ name: "isActive", label: t.dash.active, type: "checkbox" as const, value: b.isActive }] : []),
  ];
  return (
    <DashShell locale={locale} t={t} user={user} active="team" q={q} businessName={loc(business, "name", locale)}>
      <Card className="p-5"><h2 className="mb-3 font-bold">{t.dash.newBarber}</h2>
        <JsonForm url={`/api/dashboard/barbers${q}`} submitLabel={t.dash.add} savedLabel={t.dash.saved} errorLabel={t.common.error} reset fields={fields()} /></Card>
      {barbers.map((b) => (
        <Card key={b.id} className="p-5">
          <details>
            <summary className="cursor-pointer font-bold">{loc(b, "name", locale)} {!b.isActive && <Badge tone="danger">—</Badge>}</summary>
            <div className="mt-4 space-y-6">
              <JsonForm url={`/api/dashboard/barbers/${b.id}${q}`} method="PATCH" submitLabel={t.dash.save} savedLabel={t.dash.saved} errorLabel={t.common.error} fields={fields(b)} />
              <section><h3 className="mb-2 font-semibold">{t.dash.schedule}</h3>
                <ScheduleEditor url={`/api/dashboard/barbers/${b.id}/schedule${q}`} hours={b.workingHours} breaks={b.breaks} withBreaks days={t.dash.weekdays}
                  labels={{ closed: t.dash.closed, open: t.dash.open, close: t.dash.close, breaks: t.dash.breaks, save: t.dash.save, saved: t.dash.saved, error: t.common.error }} /></section>
              <section><h3 className="mb-2 font-semibold">{t.dash.daysOff}</h3>
                <ul className="mb-3 space-y-1 text-sm">{b.daysOff.map((d) => <li key={d.id} className="flex items-center gap-2">{formatDateTime(d.startAt, locale)} → {formatDateTime(d.endAt, locale)} {d.reason && `· ${d.reason}`}
                  <ActionButton url={`/api/dashboard/days-off/${d.id}${q}`} method="DELETE" label={t.dash.delete} variant="ghost" errorLabel={t.common.error} /></li>)}</ul>
                <JsonForm url={`/api/dashboard/barbers/${b.id}/days-off${q}`} submitLabel={t.dash.add} savedLabel={t.dash.saved} errorLabel={t.common.error} reset
                  fields={[{ name: "startAt", label: t.dash.from, type: "datetime-local", required: true }, { name: "endAt", label: t.dash.to, type: "datetime-local", required: true }, { name: "reason", label: t.dash.reason, type: "text" }]} /></section>
              <ActionButton url={`/api/dashboard/barbers/${b.id}${q}`} method="DELETE" label={t.dash.delete} variant="danger" confirmLabel={`${t.dash.delete}?`} errorLabel={t.common.error} doneLabel={t.dash.archived} />
            </div>
          </details>
        </Card>
      ))}
    </DashShell>
  );
}
