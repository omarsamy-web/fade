import { notFound } from "next/navigation";
import { MockPay } from "@/components/mock-pay";
import { Card } from "@/components/ui/card";
import { formatEGP } from "@/lib/format";
import { db } from "@/server/db";
import { pageContext } from "@/server/page-helpers";
import { getPaymentProvider } from "@/server/providers/payments";

export const metadata = { title: "Payment", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function MockPayPage({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale, t } = await pageContext(params);
  const { ref } = await params;
  if (process.env.NODE_ENV === "production" || getPaymentProvider()?.name !== "mock") notFound();
  const pay = await db.payment.findFirst({ where: { provider: "mock", providerRef: ref } });
  if (!pay) notFound();
  const p = t.pay;
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <Card className="space-y-4 p-6"><h1 className="text-center text-xl font-extrabold">{p.mockTitle}</h1>
        <p className="text-center text-sm text-muted">{p.mockNote}</p>
        <MockPay reference={ref} amount={formatEGP(Number(pay.amount), locale)} locale={locale} labels={{ pay: p.pay, fail: p.fail, paid: p.paid, failed: p.failed, account: p.account, error: t.common.error }} />
      </Card>
    </main>
  );
}
