import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionary";
import { formatEGP } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { Tabs } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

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
        <Select aria-label="Select"><option>Option A</option><option>Option B</option></Select>
        <Textarea aria-label="Textarea" rows={3} placeholder="Notes" />
        <Checkbox label="Checkbox" defaultChecked />
      </Card>
      <Card className="space-y-3 p-6">
        <h2 className="font-bold">{t.design.states}</h2>
        <div className="flex flex-wrap gap-2">
          <Badge>Pending</Badge><Badge tone="accent">Confirmed</Badge><Badge tone="success">Completed</Badge><Badge tone="danger">Cancelled</Badge>
        </div>
        <p>{t.design.price}: {formatEGP(150, locale)}</p>
      </Card>
      <Card className="space-y-4 p-6">
        <h2 className="font-bold">Navigation &amp; data</h2>
        <Tabs label="demo" active="a" items={[{ key: "a", href: "#", label: "Overview" }, { key: "b", href: "#", label: "Services" }]} />
        <div className="grid gap-3 sm:grid-cols-2"><StatCard label="Revenue" value={formatEGP(200, locale)} detail="2 bookings" /><StatCard label="Upcoming" value="0" /></div>
        <Pagination href={() => "#"} page={2} pages={5} prev="Prev" next="Next" />
        <EmptyState title={t.common.empty} />
        <div className="space-y-2"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-24" /></div>
      </Card>
    </main>
  );
}
