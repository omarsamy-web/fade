import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionary";
import { formatEGP } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export const metadata = { title: "Design system", robots: { index: false } };

export default async function DesignPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  return (
    <main className="mx-auto max-w-3xl space-y-8 px-4 py-10">
      <h1 className="text-3xl font-extrabold">{t.design.title}</h1>
      <Card className="space-y-4 p-6">
        <h2 className="font-bold">{t.design.buttons}</h2>
        <div className="flex flex-wrap gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button loading>{t.common.loading}</Button>
        </div>
      </Card>
      <Card className="space-y-4 p-6">
        <h2 className="font-bold">{t.design.forms}</h2>
        <Input label="Phone" placeholder="01XXXXXXXXX" dir="ltr" />
        <Input label="Phone" defaultValue="123" error={t.common.error} dir="ltr" />
      </Card>
      <Card className="space-y-3 p-6">
        <h2 className="font-bold">{t.design.states}</h2>
        <div className="flex flex-wrap gap-2">
          <Badge>Pending</Badge><Badge tone="accent">Confirmed</Badge><Badge tone="success">Completed</Badge><Badge tone="danger">Cancelled</Badge>
        </div>
        <p>{t.design.price}: {formatEGP(150, locale)}</p>
      </Card>
    </main>
  );
}
