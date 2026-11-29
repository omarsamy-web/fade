import { loc } from "@/i18n/loc";
import { db } from "@/server/db";
import { dashPage } from "@/server/dash-page";
import { ActionButton, JsonForm, ScheduleEditor, UploadForm } from "@/components/dash/forms";
import { DashShell } from "@/components/dash/shell";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Settings", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function SettingsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ businessId?: string }> }) {
  const { businessId } = await searchParams;
  const { locale, t, user, business: b, q } = await dashPage(params, businessId);
  if (!b) return <DashShell locale={locale} t={t} user={user} active="settings"><p>{t.dash.noBusiness}</p></DashShell>;
  const [location, areas, hours, holidays, images] = await Promise.all([
    db.businessLocation.findUnique({ where: { businessId: b.id } }),
    db.area.findMany({ include: { city: true }, orderBy: { nameEn: "asc" } }),
    db.workingHours.findMany({ where: { businessId: b.id, barberId: null } }),
    db.holiday.findMany({ where: { businessId: b.id, date: { gte: new Date(Date.now() - 86400000) } }, orderBy: { date: "asc" } }),
    db.businessImage.findMany({ where: { businessId: b.id }, orderBy: { sortOrder: "asc" } }),
  ]);
  const err = t.common.error;
  return (
    <DashShell locale={locale} t={t} user={user} active="settings" q={q} businessName={loc(b, "name", locale)}>
      <Card className="p-5"><h2 className="mb-3 font-bold">{t.dash.businessInfo}</h2>
        <JsonForm url={`/api/dashboard/business${q}`} method="PATCH" submitLabel={t.dash.save} savedLabel={t.dash.saved} errorLabel={err}
          fields={[
            { name: "nameAr", label: t.dash.nameAr, type: "text", required: true, value: b.nameAr }, { name: "nameEn", label: t.dash.nameEn, type: "text", required: true, value: b.nameEn },
            { name: "descriptionAr", label: t.dash.descAr, type: "textarea", nullable: true, value: b.descriptionAr }, { name: "descriptionEn", label: t.dash.descEn, type: "textarea", nullable: true, value: b.descriptionEn },
            { name: "phone", label: t.dash.phone, type: "tel", required: true, value: b.phone }, { name: "whatsapp", label: t.dash.whatsapp, type: "tel", nullable: true, value: b.whatsapp },
            { name: "address", label: t.dash.address, type: "text", required: true, value: location?.address },
            { name: "areaId", label: t.dash.area, type: "select", value: location?.areaId, options: areas.map((a) => ({ value: a.id, label: `${loc(a, "name", locale)} — ${loc(a.city, "name", locale)}` })) },
            { name: "lat", label: "Lat", type: "number", nullable: true, step: 0.000001, value: location?.lat ?? null }, { name: "lng", label: "Lng", type: "number", nullable: true, step: 0.000001, value: location?.lng ?? null },
          ]} /></Card>
      <Card className="p-5"><h2 className="mb-3 font-bold">{t.dash.policies}</h2>
        <JsonForm url={`/api/dashboard/business${q}`} method="PATCH" submitLabel={t.dash.save} savedLabel={t.dash.saved} errorLabel={err}
          fields={[
            { name: "slotStepMinutes", label: t.dash.slotStep, type: "select", numeric: true, value: String(b.slotStepMinutes), options: [5, 10, 15, 20, 30, 60].map((n) => ({ value: String(n), label: String(n) })) },
            { name: "minNoticeMinutes", label: t.dash.minNotice, type: "number", required: true, value: b.minNoticeMinutes },
            { name: "maxAdvanceDays", label: t.dash.maxAdvance, type: "number", required: true, value: b.maxAdvanceDays },
            { name: "cancelWindowHours", label: t.dash.cancelWindow, type: "number", required: true, value: b.cancelWindowHours },
            { name: "autoConfirm", label: t.dash.autoConfirm, type: "checkbox", value: b.autoConfirm }, { name: "isActive", label: t.dash.accepting, type: "checkbox", value: b.isActive },
            { name: "acceptsOnlinePayment", label: t.dash.acceptsOnline, type: "checkbox", value: b.acceptsOnlinePayment },
          ]} /></Card>
      <Card className="p-5"><h2 className="mb-3 font-bold">{t.dash.hours}</h2>
        <ScheduleEditor wrap="hours" url={`/api/dashboard/business/hours${q}`} hours={hours} days={t.dash.weekdays} labels={{ closed: t.dash.closed, open: t.dash.open, close: t.dash.close, breaks: t.dash.breaks, save: t.dash.save, saved: t.dash.saved, error: err }} /></Card>
      <Card className="p-5"><h2 className="mb-3 font-bold">{t.dash.holidays}</h2>
        <ul className="mb-3 space-y-1">{holidays.map((h) => <li key={h.id} className="flex items-center gap-2"><span dir="ltr">{h.date.toISOString().slice(0, 10)}</span>{h.reason && <span className="text-muted">{h.reason}</span>}<ActionButton url={`/api/dashboard/holidays/${h.id}${q}`} method="DELETE" label={t.dash.delete} variant="ghost" errorLabel={err} /></li>)}</ul>
        <JsonForm url={`/api/dashboard/holidays${q}`} submitLabel={t.dash.add} savedLabel={t.dash.saved} errorLabel={err} reset fields={[{ name: "date", label: t.dash.date, type: "date", required: true }, { name: "reason", label: t.dash.reason, type: "text" }]} /></Card>
      <Card className="space-y-4 p-5"><h2 className="font-bold">{t.dash.images}</h2>
        <UploadForm kind="logo" url={`/api/dashboard/images${q}`} label={t.dash.logo} uploadLabel={t.dash.upload} errorLabel={err} savedLabel={t.dash.saved} />
        <UploadForm kind="cover" url={`/api/dashboard/images${q}`} label={t.dash.cover} uploadLabel={t.dash.upload} errorLabel={err} savedLabel={t.dash.saved} />
        <UploadForm kind="gallery" url={`/api/dashboard/images${q}`} label={t.dash.gallery} uploadLabel={t.dash.upload} errorLabel={err} savedLabel={t.dash.saved} />
        <ul className="flex flex-wrap gap-3">{images.map((im) => (
          <li key={im.id} className="space-y-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={im.url} alt="" className="size-24 rounded-xl object-cover" />
            <ActionButton url={`/api/dashboard/images/${im.id}${q}`} method="DELETE" label={t.dash.delete} variant="ghost" errorLabel={err} />
          </li>))}</ul></Card>
      <Card className="p-5"><h2 className="mb-2 font-bold">{t.dash.notifSettings}</h2><p className="text-muted">{t.dash.notifSoon}</p></Card>
    </DashShell>
  );
}
