import { notFound } from "next/navigation";
import { loc } from "@/i18n/loc";
import { db } from "@/server/db";
import { customerPageContext } from "@/server/page-helpers";
import { getBusinessBySlug } from "@/server/services/catalog";
import { getPaymentProvider } from "@/server/providers/payments";
import { BookingFlow } from "@/components/booking-flow";
import { SiteFooter, SiteHeader } from "@/components/site-header";

export const metadata = { title: "Book", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function BookPage({ params, searchParams }: { params: Promise<{ locale: string; slug: string }>; searchParams: Promise<{ service?: string }> }) {
  const { locale, t, user } = await customerPageContext(params);
  const { slug } = await params;
  const { service } = await searchParams;
  const b = await getBusinessBySlug(slug);
  if (!b) notFound();
  const [barbers, profile] = await Promise.all([
    db.barber.findMany({ where: { businessId: b.id, isActive: true }, include: { services: { select: { serviceId: true } } }, orderBy: { createdAt: "asc" } }),
    user ? db.customerProfile.findUnique({ where: { userId: user.id } }) : null,
  ]);
  let onlinePayment = false;
  try { onlinePayment = b.acceptsOnlinePayment && getPaymentProvider() !== null; } catch { /* misconfigured provider: cash only */ }
  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} switchPath={`/b/${slug}/book`} />
      <main className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="mb-1 text-2xl font-extrabold">{t.book.title}</h1>
        <p className="mb-6 text-muted">{loc(b, "name", locale)}</p>
        <BookingFlow
          business={{ id: b.id, slug: b.slug, name: loc(b, "name", locale) }}
          services={b.services.map((s) => ({ id: s.id, name: loc(s, "name", locale), price: Number(s.price), discountPrice: s.discountPrice ? Number(s.discountPrice) : null, durationMin: s.durationMin }))}
          barbers={barbers.map((br) => ({ id: br.id, name: loc(br, "name", locale), serviceIds: br.services.map((x) => x.serviceId) }))}
          user={user ? { name: user.name, phone: profile?.savedPhone ?? user.phone ?? "" } : null}
          locale={locale} t={t} maxAdvanceDays={b.maxAdvanceDays} preselect={service} onlinePayment={onlinePayment}
        />
      </main>
      <SiteFooter t={t} />
    </>
  );
}
