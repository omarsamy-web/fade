import { loc } from "@/i18n/loc";
import { formatEGP } from "@/lib/format";
import { db } from "@/server/db";
import { dashPage } from "@/server/dash-page";
import { ActionButton, JsonForm, type Field } from "@/components/dash/forms";
import { DashShell } from "@/components/dash/shell";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Services", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ServicesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ businessId?: string }> }) {
  const { businessId } = await searchParams;
  const { locale, t, user, business, q } = await dashPage(params, businessId);
  if (!business) return <DashShell locale={locale} t={t} user={user} active="services"><p>{t.dash.noBusiness}</p></DashShell>;
  const [services, categories] = await Promise.all([
    db.service.findMany({ where: { businessId: business.id }, orderBy: [{ isActive: "desc" }, { price: "asc" }] }),
    db.serviceCategory.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  const catById = new Map(categories.map((c) => [c.id, c]));
  const catOptions = categories.map((c) => ({ value: c.id, label: loc(c, "name", locale) }));
  const fields = (s?: (typeof services)[number]): Field[] => [
    { name: "categoryId", label: t.dash.category, type: "select", options: catOptions, value: s?.categoryId },
    { name: "durationMin", label: t.dash.duration, type: "number", required: true, value: s?.durationMin ?? 30 },
    { name: "nameAr", label: t.dash.nameAr, type: "text", required: true, value: s?.nameAr },
    { name: "nameEn", label: t.dash.nameEn, type: "text", required: true, value: s?.nameEn },
    { name: "price", label: t.dash.price, type: "number", required: true, step: 0.5, value: s ? Number(s.price) : undefined },
    { name: "discountPrice", label: t.dash.discount, type: "number", nullable: true, step: 0.5, value: s?.discountPrice ? Number(s.discountPrice) : null },
    { name: "descriptionAr", label: t.dash.descAr, type: "textarea", nullable: true, value: s?.descriptionAr },
    { name: "descriptionEn", label: t.dash.descEn, type: "textarea", nullable: true, value: s?.descriptionEn },
    ...(s ? [{ name: "isActive", label: t.dash.active, type: "checkbox" as const, value: s.isActive }] : []),
  ];
  return (
    <DashShell locale={locale} t={t} user={user} active="services" q={q} businessName={loc(business, "name", locale)}>
      <Card className="p-5">
        <h2 className="mb-3 font-bold">{t.dash.newService}</h2>
        <JsonForm url={`/api/dashboard/services${q}`} submitLabel={t.dash.add} savedLabel={t.dash.saved} errorLabel={t.common.error} reset fields={fields()} />
      </Card>
      {services.map((s) => (
        <Card key={s.id} className="p-5">
          <details>
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
              <span className="font-bold">{loc(s, "name", locale)} {catById.get(s.categoryId) && <Badge>{loc(catById.get(s.categoryId)!, "name", locale)}</Badge>} {!s.isActive && <Badge tone="danger">—</Badge>}</span>
              <span>{s.discountPrice ? <><s className="text-muted">{formatEGP(Number(s.price), locale)}</s> <b className="text-accent-strong">{formatEGP(Number(s.discountPrice), locale)}</b></> : <b>{formatEGP(Number(s.price), locale)}</b>} · {s.durationMin} {t.shop.min}</span>
            </summary>
            <div className="mt-4 space-y-3">
              <JsonForm url={`/api/dashboard/services/${s.id}${q}`} method="PATCH" submitLabel={t.dash.save} savedLabel={t.dash.saved} errorLabel={t.common.error} fields={fields(s)} />
              <ActionButton url={`/api/dashboard/services/${s.id}${q}`} method="DELETE" label={t.dash.delete} variant="danger" confirmLabel={`${t.dash.delete}?`} errorLabel={t.common.error} doneLabel={t.dash.archived} />
            </div>
          </details>
        </Card>
      ))}
    </DashShell>
  );
}
