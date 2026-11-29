import { loc } from "@/i18n/loc";
import { db } from "@/server/db";
import { adminPage } from "@/server/admin-page";
import { AdminShell } from "@/components/dash/admin-shell";
import { ActionButton, JsonForm } from "@/components/dash/forms";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Catalog", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function CatalogPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t, user } = await adminPage(params);
  const [categories, govs, cities, areas] = await Promise.all([
    db.serviceCategory.findMany({ orderBy: { sortOrder: "asc" } }),
    db.governorate.findMany({ orderBy: { nameEn: "asc" } }),
    db.city.findMany({ orderBy: { nameEn: "asc" } }),
    db.area.findMany({ orderBy: { nameEn: "asc" } }),
  ]);
  const err = t.common.error;
  const del = (url: string) => <ActionButton url={url} method="DELETE" label={t.dash.delete} variant="ghost" errorLabel={err} confirmLabel={`${t.dash.delete}?`} />;
  const nameFields = (slug = true) => [
    ...(slug ? [{ name: "slug", label: t.admin.slug, type: "text" as const, required: true }] : []),
    { name: "nameAr", label: t.dash.nameAr, type: "text" as const, required: true }, { name: "nameEn", label: t.dash.nameEn, type: "text" as const, required: true },
  ];
  return (
    <AdminShell locale={locale} t={t} user={user} active="catalog">
      <Card className="p-5">
        <h2 className="mb-3 font-bold">{t.admin.category}</h2>
        <ul className="mb-4 divide-y divide-border">{categories.map((c) => <li key={c.id} className="flex items-center justify-between py-2"><span>{loc(c, "name", locale)} <span className="text-sm text-muted" dir="ltr">{c.slug}</span></span>{del(`/api/admin/categories/${c.id}`)}</li>)}</ul>
        <h3 className="mb-2 font-semibold">{t.admin.newCategory}</h3>
        <JsonForm url="/api/admin/categories" submitLabel={t.dash.add} savedLabel={t.dash.saved} errorLabel={err} reset fields={nameFields()} />
      </Card>
      <Card className="p-5">
        <h2 className="mb-3 font-bold">{t.admin.governorates} / {t.admin.cities} / {t.admin.areas}</h2>
        <ul className="mb-4 space-y-3">
          {govs.map((g) => (
            <li key={g.id}><div className="flex items-center justify-between"><b>{loc(g, "name", locale)}</b>{del(`/api/admin/locations/governorate/${g.id}`)}</div>
              <ul className="ms-4 space-y-1">{cities.filter((c) => c.governorateId === g.id).map((c) => (
                <li key={c.id}><div className="flex items-center justify-between"><span>{loc(c, "name", locale)}</span>{del(`/api/admin/locations/city/${c.id}`)}</div>
                  <ul className="ms-4 text-sm text-muted">{areas.filter((a) => a.cityId === c.id).map((a) => <li key={a.id} className="flex items-center justify-between"><span>{loc(a, "name", locale)}</span>{del(`/api/admin/locations/area/${a.id}`)}</li>)}</ul></li>
              ))}</ul></li>
          ))}
        </ul>
        <h3 className="mb-2 font-semibold">{t.admin.newLocation}</h3>
        <JsonForm url="/api/admin/locations" submitLabel={t.dash.add} savedLabel={t.dash.saved} errorLabel={err} reset
          fields={[
            { name: "kind", label: t.admin.kind, type: "select", options: [{ value: "governorate", label: t.admin.governorates }, { value: "city", label: t.admin.cities }, { value: "area", label: t.admin.areas }] },
            { name: "parentId", label: t.admin.parent, type: "select", options: [{ value: "", label: "—" }, ...govs.map((g) => ({ value: g.id, label: `${loc(g, "name", locale)} (${t.admin.governorates})` })), ...cities.map((c) => ({ value: c.id, label: `${loc(c, "name", locale)} (${t.admin.cities})` }))] },
            ...nameFields(),
          ]} />
      </Card>
    </AdminShell>
  );
}
