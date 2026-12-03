import Link from "next/link";
import type { VerificationStatus } from "@prisma/client";
import { loc } from "@/i18n/loc";
import { adminPage } from "@/server/admin-page";
import { PAGE, listBusinesses } from "@/server/services/admin";
import { AdminShell, Pager } from "@/components/dash/admin-shell";
import { ActionButton } from "@/components/dash/forms";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Businesses", robots: { index: false } };
export const dynamic = "force-dynamic";
const STATES: VerificationStatus[] = ["PENDING", "APPROVED", "REJECTED"];
type Filter = VerificationStatus | "ALL";

export default async function BusinessesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ v?: string; page?: string }> }) {
  const { locale, t, user } = await adminPage(params);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const verification: Filter = sp.v === "ALL" ? "ALL" : STATES.find((s) => s === sp.v) ?? "PENDING";
  const { items, total } = await listBusinesses({ verification: verification === "ALL" ? undefined : verification, page });
  const label: Record<Filter, string> = { ALL: t.admin.all, PENDING: t.admin.pending, APPROVED: t.admin.approved, REJECTED: t.admin.rejected };
  const href = (p: number) => `/${locale}/admin/businesses?v=${verification}&page=${p}`;
  const act = (id: string, action: string, text: string, variant: "primary" | "danger" | "secondary") => (
    <ActionButton url={`/api/admin/businesses/${id}`} patch body={{ action }} label={text} variant={variant} errorLabel={t.common.error} confirmLabel={action === "reject" || action === "suspend" ? `${text}?` : undefined} />
  );
  return (
    <AdminShell locale={locale} t={t} user={user} active="businesses">
      <div className="flex gap-2">{(["ALL", ...STATES] as Filter[]).map((s) => <Link key={s} href={`/${locale}/admin/businesses?v=${s}`} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${s === verification ? "bg-accent text-accent-foreground" : "bg-border/60"}`}>{label[s]}</Link>)}</div>
      <Card className="divide-y divide-border">
        {items.length === 0 && <p className="p-4 text-muted">{t.common.empty}</p>}
        {items.map((b) => (
          <div key={b.id} className="space-y-2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold">{loc(b, "name", locale)} <Badge>{b.type}</Badge> {!b.isActive && <Badge tone="danger">suspended</Badge>}</p>
                <p className="text-sm text-muted">{t.admin.owner}: {b.owner.name} · <span dir="ltr">{b.owner.email ?? ""} {b.owner.phone ?? ""}</span></p>
                <p className="text-sm text-muted">{b.location?.address} · <span dir="ltr">{b.phone}</span></p>
                {b.verificationDoc?.note && <p className="text-sm">{t.admin.note}: {b.verificationDoc.note}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/${locale}/dashboard?businessId=${b.id}`} className="rounded-lg bg-charcoal px-3 py-2 text-sm font-semibold text-white">{t.admin.openDashboard}</Link>
                {b.verification !== "APPROVED" && act(b.id, "approve", t.admin.approve, "primary")}
                {b.verification !== "REJECTED" && act(b.id, "reject", t.admin.reject, "danger")}
                {b.isActive ? act(b.id, "suspend", t.admin.suspend, "secondary") : act(b.id, "activate", t.admin.activate, "secondary")}
              </div>
            </div>
          </div>
        ))}
      </Card>
      <Pager href={href} page={page} hasNext={total > page * PAGE} t={t} />
    </AdminShell>
  );
}
