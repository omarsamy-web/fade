import Link from "next/link";
import { loc } from "@/i18n/loc";
import { formatEGP } from "@/lib/format";
import { customerPageContext } from "@/server/page-helpers";
import { getHomeData } from "@/server/services/catalog";
import { BusinessCard } from "@/components/business-card";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { Card } from "@/components/ui/card";
import { controlClass, selectClass } from "@/components/ui/control";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export const dynamic = "force-dynamic";

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t, user } = await customerPageContext(params);
  const { featured, topRated, areas, categories, offers, reviews } = await getHomeData();
  const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section className="mx-auto mt-12 max-w-6xl px-4 md:mt-16">
      <h2 className="mb-5 text-xl font-extrabold md:text-2xl">{title}</h2>
      {children}
    </section>
  );
  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main>
        <section className="bg-gradient-to-b from-charcoal to-background px-4 pb-14 pt-12 text-white md:pb-20 md:pt-20">
          <div className="mx-auto max-w-6xl">
            <p dir="ltr" className="mb-4 text-xs tracking-[0.3em] text-accent uppercase">{t.tagline}</p>
            <h1 className="max-w-2xl text-3xl font-extrabold leading-tight sm:text-4xl md:text-6xl">{t.hero.title}</h1>
            <p className="mt-4 max-w-xl text-lg text-white/70">{t.hero.subtitle}</p>
            <form action={`/${locale}/explore`} className="mt-8 grid gap-3 rounded-2xl bg-surface p-3 text-foreground shadow-card md:grid-cols-[1fr_1fr_1fr_auto]">
              <select name="area" aria-label={t.home.city} className={cn(selectClass, "h-12")}>
                <option value="">{t.home.allAreas}</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.slug}>{loc(a, "name", locale)} — {loc(a.city, "name", locale)}</option>
                ))}
              </select>
              <input name="q" aria-label={t.home.searchPlaceholder} placeholder={t.home.searchPlaceholder} className={cn(controlClass, "h-12")} />
              <select name="category" aria-label={t.home.servicePlaceholder} className={cn(selectClass, "h-12")}>
                <option value="">{t.home.servicePlaceholder}</option>
                {categories.map((c) => (<option key={c.id} value={c.slug}>{loc(c, "name", locale)}</option>))}
              </select>
              <Button size="lg" className="h-12">{t.hero.search}</Button>
            </form>
          </div>
        </section>

        <section className="mx-auto mt-10 grid max-w-6xl gap-4 px-4 sm:grid-cols-3" aria-label={t.values.title}>
          {([[t.values.easy, t.values.easyD, "M8 2v4M16 2v4M3 9h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"], [t.values.trusted, t.values.trustedD, "M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6l8-3Zm-3.500 9 2.500 2.500L16 9.500"], [t.values.fast, t.values.fastD, "M13 2 4 14h7l-1 8 9-12h-7l1-8Z"]] as const).map(([h, d, icon]) => (
            <Card key={h} className="flex items-start gap-4 p-5">
              <svg viewBox="0 0 24 24" className="size-8 shrink-0 text-accent" fill="none" stroke="currentColor" strokeWidth="1.500" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={icon} /></svg>
              <div><h3 className="font-bold">{h}</h3><p className="text-sm text-muted">{d}</p></div>
            </Card>
          ))}
        </section>

        <Section title={t.home.featured}>
          {featured.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{featured.map((b) => <BusinessCard key={b.id} b={b} locale={locale} t={t} />)}</div>
          ) : <p className="text-muted">{t.common.empty}</p>}
        </Section>

        <Section title={t.home.topRated}>
          {topRated.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{topRated.map((b) => <BusinessCard key={b.id} b={b} locale={locale} t={t} />)}</div>
          ) : <p className="text-muted">{t.home.noReviews}</p>}
        </Section>

        <Section title={t.home.popularServices}>
          <div className="flex flex-wrap gap-3">
            {categories.map((c) => (
              <Link key={c.id} href={`/${locale}/explore?category=${c.slug}`} className="rounded-full border border-border bg-surface px-5 py-2 font-semibold shadow-card hover:border-accent">{loc(c, "name", locale)}</Link>
            ))}
          </div>
        </Section>

        <Section title={t.home.nearby}>
          <p className="text-muted">
            <Link href={`/${locale}/explore?near=1`} className="font-semibold text-accent-strong underline">{t.home.viewAll}</Link>
          </p>
        </Section>

        <Section title={t.home.offers}>
          {offers.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {offers.map((s) => (
                <Link key={s.id} href={`/${locale}/b/${s.business.slug}`}>
                  <Card className="p-4 hover:border-accent">
                    <p className="font-bold">{loc(s, "name", locale)}</p>
                    <p className="text-sm text-muted">{loc(s.business, "name", locale)}</p>
                    <p className="mt-2"><span className="text-muted line-through">{formatEGP(Number(s.price), locale)}</span> <span className="font-bold text-accent-strong">{formatEGP(Number(s.discountPrice), locale)}</span></p>
                  </Card>
                </Link>
              ))}
            </div>
          ) : <p className="text-muted">{t.home.noOffers}</p>}
        </Section>

        <Section title={t.home.how}>
          <ol className="grid gap-4 md:grid-cols-3">
            {[[t.home.how1, t.home.how1d], [t.home.how2, t.home.how2d], [t.home.how3, t.home.how3d]].map(([h, d], i) => (
              <li key={h}><Card className="p-5"><span className="text-3xl font-black text-accent-strong">{i + 1}</span><h3 className="mt-2 font-bold">{h}</h3><p className="text-sm text-muted">{d}</p></Card></li>
            ))}
          </ol>
        </Section>

        <Section title={t.home.reviews}>
          {reviews.length ? (
            <div className="grid gap-4 md:grid-cols-3">
              {reviews.map((r) => (
                <Card key={r.id} className="p-5">
                  <p>{"★".repeat(r.rating)}</p>
                  <p className="mt-2">{r.comment}</p>
                  <p className="mt-3 text-sm text-muted">{r.user.name} · {loc(r.business, "name", locale)}</p>
                </Card>
              ))}
            </div>
          ) : <p className="text-muted">{t.home.noReviews}</p>}
        </Section>

        <section className="mx-auto mt-16 max-w-6xl px-4">
          <div className="rounded-3xl bg-charcoal p-8 text-white md:p-12">
            <h2 className="text-2xl font-extrabold md:text-3xl">{t.home.joinTitle}</h2>
            <p className="mt-2 text-white/70">{t.home.joinBody}</p>
            <ButtonLink href={`/${locale}/register?owner=1`} size="lg" className="mt-6">{t.home.join}</ButtonLink>
          </div>
        </section>
      </main>
      <SiteFooter t={t} />
    </>
  );
}
