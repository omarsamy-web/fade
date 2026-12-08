import Link from "next/link";
import { redirect } from "next/navigation";
import { loc } from "@/i18n/loc";
import { formatDateTime, formatEGP } from "@/lib/format";
import { customerPageContext } from "@/server/page-helpers";
import { getAccountData } from "@/server/services/account";
import { BusinessCard } from "@/components/business-card";
import { ReviewForm } from "@/components/review-form";
import { JsonForm } from "@/components/dash/forms";
import { ManageBooking } from "@/components/manage-booking";
import { ProfileForm } from "@/components/profile-form";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export const metadata = { title: "My account", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AccountPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t, user } = await customerPageContext(params);
  if (!user) redirect(`/${locale}/login?next=/${locale}/account`);
  const d = await getAccountData(user.id);
  const list = (rows: typeof d.upcoming, empty: string, manage = false, reviewable = false) =>
    rows.length ? (
      <ul className="divide-y divide-border">
        {rows.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div>
              <Link href={`/${locale}/b/${a.business.slug}`} className="font-semibold">{loc(a.business, "name", locale)}</Link>
              <p className="text-sm text-muted">{formatDateTime(a.startAt, locale)} · {loc(a.barber, "name", locale)}</p>
            </div>
            <div className="flex items-center gap-2"><Badge tone={a.status === "CANCELLED" || a.status === "NO_SHOW" ? "danger" : a.status === "COMPLETED" ? "success" : "accent"}>{t.book.status[a.status]}</Badge><span className="font-semibold">{formatEGP(Number(a.total), locale)}</span></div>
            {reviewable && a.status === "COMPLETED" && !a.review && <ReviewForm appointmentId={a.id} t={t} />}
            {manage && <ManageBooking id={a.id} slug={a.business.slug} serviceIds={a.items.map((i) => i.serviceId)} barberId={a.barberId} locale={locale} maxAdvanceDays={a.business.maxAdvanceDays} t={t} />}
          </li>
        ))}
      </ul>
    ) : <p className="text-muted">{empty}</p>;
  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} switchPath="/account" />
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        <h1 className="text-3xl font-extrabold">{t.account.title}</h1>
        <Card id="profile" className="scroll-mt-20 p-5">
          <h2 className="mb-3 font-bold">{t.account.profile}</h2>
          <ProfileForm initial={{ name: user.name, savedPhone: d.profile?.savedPhone ?? user.phone ?? "" }} labels={{ name: t.auth.name, phone: t.auth.phone, save: t.account.save, saved: t.account.saved, invalidPhone: t.auth.invalidPhone, error: t.common.error }} />
        </Card>
        <Card id="bookings" className="scroll-mt-20 p-5"><h2 className="mb-3 font-bold">{t.account.upcoming}</h2>{list(d.upcoming, t.account.noUpcoming, true)}</Card>
        <Card className="p-5"><h2 className="mb-3 font-bold">{t.account.history}</h2>{list(d.history, t.account.noHistory, false, true)}</Card>
        <section id="favorites" className="scroll-mt-20">
          <h2 className="mb-3 font-bold">{t.account.favorites}</h2>
          {d.favorites.length ? <div className="grid gap-5 sm:grid-cols-2">{d.favorites.map((f) => <BusinessCard key={f.businessId} b={f.business} locale={locale} t={t} />)}</div> : <p className="text-muted">{t.account.noFavorites}</p>}
        </section>
        <Card className="p-5">
          <h2 className="mb-3 font-bold">{t.community.complain}</h2>
          <JsonForm url="/api/complaints" submitLabel={t.community.submit} savedLabel={t.dash.saved} errorLabel={t.common.error} reset
            fields={[{ name: "subject", label: t.community.subject, type: "text", required: true }, { name: "body", label: t.community.body, type: "textarea", required: true }]} />
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 font-bold">{t.account.notifications}</h2>
          {d.notifications.length ? <ul className="divide-y divide-border">{d.notifications.map((n) => <li key={n.id} className="py-2"><p className="font-semibold">{n.title}</p><p className="text-sm text-muted">{n.body}</p></li>)}</ul> : <p className="text-muted">{t.account.noNotifications}</p>}
        </Card>
      </main>
      <SiteFooter t={t} />
    </>
  );
}
