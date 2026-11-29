import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { formatEGP } from "@/lib/format";
import { db } from "@/server/db";
import { pageContext } from "@/server/page-helpers";

export const metadata = { title: "Fawry payment", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Shows the Fawry reference number so the customer can pay at any Fawry outlet or in the Fawry app. */
export default async function FawryPage({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale, t } = await pageContext(params);
  const { ref } = await params;
  const pay = await db.payment.findFirst({ where: { provider: "fawry", providerRef: ref, status: "PENDING" } });
  if (!pay) notFound();
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <Card className="space-y-3 p-6 text-center"><h1 className="text-xl font-extrabold">{t.pay.fawryTitle}</h1>
        <p className="text-4xl font-extrabold tracking-widest" dir="ltr">{ref}</p>
        <p className="text-lg font-bold">{formatEGP(Number(pay.amount), locale)}</p>
        <p className="text-sm text-muted">{t.pay.fawryNote}</p></Card>
    </main>
  );
}
