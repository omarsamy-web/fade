import Link from "next/link";
import { formatDateTime } from "@/lib/format";
import { adminPage } from "@/server/admin-page";
import { listComplaints, listReviews } from "@/server/services/admin";
import { AdminShell } from "@/components/dash/admin-shell";
import { ActionButton } from "@/components/dash/forms";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Moderation", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ModerationPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ reported?: string }> }) {
  const { locale, t, user } = await adminPage(params);
  const sp = await searchParams;
  const reportedOnly = sp.reported === "1";
  const [reviews, complaints] = await Promise.all([listReviews({ reportedOnly }), listComplaints()]);
  const err = t.common.error;
  return (
    <AdminShell locale={locale} t={t} user={user} active="moderation">
      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">{t.shop.reviews}</h2>
          <Link href={`/${locale}/admin/moderation${reportedOnly ? "" : "?reported=1"}`} className="text-sm font-semibold text-accent-strong">{reportedOnly ? t.home.viewAll : t.admin.reportedOnly}</Link></div>
        {reviews.length === 0 ? <p className="text-muted">{t.common.empty}</p> : (
          <ul className="divide-y divide-border">{reviews.map((r) => (
            <li key={r.id} className="space-y-1 py-3">
              <p>{"★".repeat(r.rating)} <b>{r.business.nameEn}</b> — {r.user.name} {r.isHidden && <Badge tone="danger">hidden</Badge>} {r.reports.length > 0 && <Badge tone="accent">{r.reports.length} {t.admin.reports}</Badge>}</p>
              {r.comment && <p>{r.comment}</p>}
              {r.reports.map((rp) => <p key={rp.id} className="text-sm text-muted">⚑ {rp.reason}</p>)}
              <ActionButton url={`/api/admin/reviews/${r.id}`} patch body={{ isHidden: !r.isHidden }} label={r.isHidden ? t.admin.unhide : t.admin.hide} variant="secondary" errorLabel={err} />
            </li>))}</ul>)}
      </Card>
      <Card className="p-5">
        <h2 className="mb-3 font-bold">{t.admin.complaints}</h2>
        {complaints.length === 0 ? <p className="text-muted">{t.common.empty}</p> : (
          <ul className="divide-y divide-border">{complaints.map((c) => (
            <li key={c.id} className="space-y-1 py-3">
              <p><b>{c.subject}</b> <Badge>{t.admin.status[c.status]}</Badge> <span className="text-sm text-muted">{c.user.name} · {c.business?.nameEn ?? "—"} · {formatDateTime(c.createdAt, locale)}</span></p>
              <p>{c.body}</p>
              <div className="flex gap-2">{(["IN_REVIEW", "RESOLVED", "DISMISSED"] as const).filter((s) => s !== c.status).map((s) => <ActionButton key={s} url={`/api/admin/complaints/${c.id}`} patch body={{ status: s }} label={t.admin.status[s]} errorLabel={err} variant="ghost" />)}</div>
            </li>))}</ul>)}
      </Card>
    </AdminShell>
  );
}
