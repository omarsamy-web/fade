import { formatDateTime, formatEGP } from "@/lib/format";
import { adminPage } from "@/server/admin-page";
import { PAGE, listTransactions } from "@/server/services/admin";
import { AdminShell, Pager } from "@/components/dash/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Transactions", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function FinancePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ page?: string }> }) {
  const { locale, t, user } = await adminPage(params);
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const rows = await listTransactions(page);
  return (
    <AdminShell locale={locale} t={t} user={user} active="finance">
      <Card className="divide-y divide-border">
        {rows.length === 0 && <p className="p-4 text-muted">{t.common.empty}</p>}
        {rows.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
            <span><Badge tone={r.type === "COMMISSION" ? "accent" : r.type === "REFUND" ? "danger" : "success"}>{r.type}</Badge> {r.payment.appointment.business.nameEn} · {r.payment.method}{r.payment.provider ? `/${r.payment.provider}` : ""}</span>
            <span><b>{formatEGP(Number(r.amount), locale)}</b> · {formatDateTime(r.createdAt, locale)}</span>
          </div>
        ))}
      </Card>
      <Pager href={(p) => `/${locale}/admin/finance?page=${p}`} page={page} hasNext={rows.length === PAGE} t={t} />
    </AdminShell>
  );
}
