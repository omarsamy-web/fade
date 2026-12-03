import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionary";
import { loc } from "@/i18n/loc";
import { formatEGP } from "@/lib/format";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { customerPageContext } from "@/server/page-helpers";
import { getBusinessBySlug } from "@/server/services/catalog";
import { Cover } from "@/components/business-card";
import { FavoriteButton } from "@/components/favorite-button";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const b = await getBusinessBySlug(slug);
  if (!b) return {};
  return { title: loc(b, "name", locale), description: loc(b, "description", locale) || getDictionary(locale).tagline, alternates: { canonical: `/${locale}/b/${slug}` } };
}

const fmtMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export default async function ShopPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, t, user } = await customerPageContext(params);
  const { slug } = await params;
  const b = await getBusinessBySlug(slug);
  if (!b) notFound();
  const isFav = user ? !!(await db.favorite.findUnique({ where: { userId_businessId: { userId: user.id, businessId: b.id } } })) : false;
  const name = loc(b, "name", locale);
  const loc_ = b.location;
  const mapQuery = loc_ ? (loc_.lat != null && loc_.lng != null ? `${loc_.lat},${loc_.lng}` : encodeURIComponent(loc_.address)) : null;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "HairSalon",
    name,
    url: `${env().APP_URL}/${locale}/b/${b.slug}`,
    telephone: b.phone,
    ...(b.ratingCount > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: Number(b.ratingAvg), reviewCount: b.ratingCount } } : {}),
    ...(loc_ ? { address: { "@type": "PostalAddress", streetAddress: loc_.address, addressLocality: loc(loc_.area.city, "name", "en"), addressCountry: "EG" }, ...(loc_.lat != null ? { geo: { "@type": "GeoCoordinates", latitude: loc_.lat, longitude: loc_.lng } } : {}) } : {}),
  };
  const hoursByDay = t.shop.days.map((d, wd) => ({ d, rows: b.workingHours.filter((h) => h.weekday === wd) }));
  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} switchPath={`/b/${b.slug}`} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <main className="mx-auto max-w-6xl px-4 py-6 pb-28 sm:pb-6">
        <Cover b={b} locale={locale} className="h-56 rounded-3xl md:h-80" />
        <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold md:text-3xl">{name}</h1>
            {loc_ && <p className="text-muted">{loc_.address} · {loc(loc_.area, "name", locale)}</p>}
            <p className="mt-1">{b.ratingCount > 0 ? `★ ${Number(b.ratingAvg).toFixed(1)} (${b.ratingCount} ${t.home.reviewsCount})` : t.home.noReviews}</p>
          </div>
          <div className="flex items-center gap-2">
            <FavoriteButton businessId={b.id} initial={isFav} loggedIn={!!user} locale={locale} labels={{ add: t.shop.favorite, remove: t.shop.unfavorite }} />
            <ButtonLink href={`/${locale}/b/${b.slug}/book`} className="hidden sm:inline-flex">{t.shop.book}</ButtonLink>
          </div>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[2fr_1fr]">
          <div className="space-y-6">
            {loc(b, "description", locale) && <Card className="p-5"><h2 className="mb-2 font-bold">{t.shop.about}</h2><p>{loc(b, "description", locale)}</p></Card>}
            <Card className="p-5" id="services">
              <h2 className="mb-3 font-bold">{t.shop.services}</h2>
              <ul className="divide-y divide-border">
                {b.services.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-semibold">{loc(s, "name", locale)} <Badge>{loc(s.category, "name", locale)}</Badge></p>
                      <p className="text-sm text-muted">{s.durationMin} {t.shop.min}</p>
                    </div>
                    <div className="flex items-center gap-3 text-end">
                      <Link href={`/${locale}/b/${b.slug}/book?service=${s.id}`} className="inline-flex h-10 items-center rounded-xl border border-border px-3.5 text-sm font-semibold transition hover:border-accent">{t.shop.book}</Link>
                      {s.discountPrice ? (<><span className="text-sm text-muted line-through">{formatEGP(Number(s.price), locale)}</span> <span className="font-bold text-accent-strong">{formatEGP(Number(s.discountPrice), locale)}</span></>) : <span className="font-bold">{formatEGP(Number(s.price), locale)}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="p-5">
              <h2 className="mb-3 font-bold">{t.shop.team}</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {b.barbers.map((br) => (
                  <li key={br.id} className="flex items-center gap-3">
                    <span aria-hidden className="flex size-12 items-center justify-center rounded-full bg-accent/20 font-bold text-accent-strong">{loc(br, "name", locale).slice(0, 1)}</span>
                    <div><p className="font-semibold">{loc(br, "name", locale)}</p>{loc(br, "bio", locale) && <p className="text-sm text-muted">{loc(br, "bio", locale)}</p>}</div>
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="p-5">
              <h2 className="mb-3 font-bold">{t.shop.gallery}</h2>
              {b.images.length ? (
                <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
                  {b.images.map((im) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={im.id} src={im.url} alt={name} loading="lazy" className="aspect-square rounded-xl object-cover" />
                  ))}
                </div>
              ) : <p className="text-muted">{t.shop.noGallery}</p>}
            </Card>
            <Card className="p-5">
              <h2 className="mb-3 font-bold">{t.shop.reviews}</h2>
              {b.reviews.length ? (
                <ul className="space-y-4">
                  {b.reviews.map((r) => (
                    <li key={r.id}><p>{"★".repeat(r.rating)}<span className="text-muted">{"★".repeat(5 - r.rating)}</span> <span className="text-sm text-muted">{r.user.name}</span></p>{r.comment && <p>{r.comment}</p>}</li>
                  ))}
                </ul>
              ) : <p className="text-muted">{t.home.noReviews}</p>}
            </Card>
          </div>
          <aside className="space-y-6">
            <Card className="p-5">
              <h2 className="mb-3 font-bold">{t.shop.hours}</h2>
              <ul className="space-y-1 text-sm">
                {hoursByDay.map(({ d, rows }) => (
                  <li key={d} className="flex justify-between"><span>{d}</span><span dir="ltr">{rows.length ? rows.map((r) => `${fmtMin(r.startMin)}–${fmtMin(r.endMin)}`).join(", ") : t.shop.closed}</span></li>
                ))}
              </ul>
            </Card>
            <Card className="p-5">
              <h2 className="mb-3 font-bold">{t.shop.location}</h2>
              {mapQuery ? (
                <a className="font-semibold text-accent-strong underline" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`}>{t.shop.openMap}</a>
              ) : null}
              <p className="mt-1 text-sm text-muted">{loc_?.address}</p>
            </Card>
            <Card className="p-5">
              <h2 className="mb-3 font-bold">{t.shop.contact}</h2>
              <div className="flex flex-wrap gap-2">
                <a className="inline-flex h-10 items-center rounded-xl border border-border px-4 font-semibold hover:border-accent" href={`tel:${b.phone}`} dir="ltr">{t.shop.call}</a>
                {b.whatsapp && <a className="inline-flex h-10 items-center rounded-xl border border-border px-4 font-semibold hover:border-accent" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${b.whatsapp.replace("+", "")}`}>{t.shop.whatsapp}</a>}
              </div>
            </Card>
          </aside>
        </div>
      </main>
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 p-3 backdrop-blur sm:hidden">
        <ButtonLink href={`/${locale}/b/${b.slug}/book`} size="lg" className="w-full">{t.shop.book}</ButtonLink>
      </div>
      <SiteFooter t={t} />
    </>
  );
}
