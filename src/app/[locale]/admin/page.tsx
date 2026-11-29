import { formatEGP } from "@/lib/format";
import { adminPage } from "@/server/admin-page";
import { platformStats } from "@/server/services/admin";
import { commissionPercent } from "@/server/services/business-admin";
import { AdminShell } from "@/components/dash/admin-shell";
import { JsonForm } from "@/components/dash/forms";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Admin", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AdminHome({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t, user } = await adminPage(params);
  const [s, pct] = await Promise.all([platformStats(), commissionPercent()]);
  const stat = (label: string, v: string) => <Card className="p-4"><p className="text-sm text-muted">{label}</p><p className="mt-1 text-2xl font-extrabold">{v}</p></Card>;
  return (
    <AdminShell locale={locale} t={t} user={user} active="overview">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stat(t.admin.customers, String(s.customers))}{stat(t.admin.shops, String(s.shops))}{stat(t.admin.pendingShops, String(s.pendingShops))}{stat(t.admin.bookings, String(s.bookings))}
        {stat(t.admin.platformRevenue, formatEGP(s.platformRevenue, locale))}{stat(t.admin.gross, formatEGP(s.grossVolume, locale))}{stat(t.admin.openComplaints, String(s.openComplaints))}{stat(t.admin.reportedReviews, String(s.reportedReviews))}
      </div>
      <Card className="p-5"><h2 className="mb-3 font-bold">{t.admin.commission}</h2>
        <JsonForm url="/api/admin/settings" method="PUT" submitLabel={t.dash.save} savedLabel={t.dash.saved} errorLabel={t.common.error} fields={[{ name: "commissionPercent", label: t.admin.commission, type: "number", step: 0.5, required: true, value: pct }]} /></Card>
    </AdminShell>
  );
}
