import Link from "next/link";
import { loc } from "@/i18n/loc";
import { db } from "@/server/db";
import { pageContext } from "@/server/page-helpers";
import { PAGE_SIZE, parseSearch, searchBusinesses } from "@/server/services/search";
import { BusinessCard } from "@/components/business-card";
import { LocateButton } from "@/components/locate-button";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Explore" };
export const dynamic = "force-dynamic";

const sel = "h-11 w-full rounded-xl border border-border bg-surface px-3";

export default async function ExplorePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale, t, user } = await pageContext(params);
  const raw = await searchParams;
  const p = parseSearch(raw);
  const [{ items, total }, cities, areas, categories] = await Promise.all([
    searchBusinesses(p),
    db.city.findMany({ orderBy: { nameEn: "asc" } }),
    db.area.findMany({ include: { city: true }, orderBy: { nameEn: "asc" } }),
    db.serviceCategory.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (page: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(p)) if (v !== undefined && k !== "page") q.set(k, String(v));
    q.set("page", String(page));
    return `/${locale}/explore?${q.toString()}`;
  };
  const e = t.explore;
  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} switchPath="/explore" />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="text-3xl font-extrabold">{e.title}</h1>
        <form className="mt-5 grid gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card sm:grid-cols-2 lg:grid-cols-4" method="get">
          <input name="q" defaultValue={p.q} placeholder={t.home.searchPlaceholder} aria-label={t.home.searchPlaceholder} className={sel} />
          <select name="city" defaultValue={p.city ?? ""} aria-label={e.allCities} className={sel}>
            <option value="">{e.allCities}</option>
            {cities.map((c) => <option key={c.id} value={c.slug}>{loc(c, "name", locale)}</option>)}
          </select>
          <select name="area" defaultValue={p.area ?? ""} aria-label={t.home.city} className={sel}>
            <option value="">{t.home.allAreas}</option>
            {areas.map((a) => <option key={a.id} value={a.slug}>{loc(a, "name", locale)} — {loc(a.city, "name", locale)}</option>)}
          </select>
          <select name="category" defaultValue={p.category ?? ""} aria-label={e.allServices} className={sel}>
            <option value="">{e.allServices}</option>
            {categories.map((c) => <option key={c.id} value={c.slug}>{loc(c, "name", locale)}</option>)}
          </select>
          <input name="minPrice" type="number" min={0} inputMode="numeric" defaultValue={p.minPrice} placeholder={e.minPrice} aria-label={e.minPrice} className={sel} />
          <input name="maxPrice" type="number" min={0} inputMode="numeric" defaultValue={p.maxPrice} placeholder={e.maxPrice} aria-label={e.maxPrice} className={sel} />
          <select name="minRating" defaultValue={p.minRating ?? ""} aria-label={e.anyRating} className={sel}>
            <option value="">{e.anyRating}</option>
            {[4.5, 4, 3].map((r) => <option key={r} value={r}>★ {r}+ {e.ratingUp}</option>)}
          </select>
          <select name="sort" defaultValue={p.sort} aria-label={e.sort} className={sel}>
            <option value="popularity">{e.popularity}</option>
            <option value="rating">{e.rating}</option>
            <option value="price_asc">{e.priceAsc}</option>
            <option value="price_desc">{e.priceDesc}</option>
            <option value="distance">{e.distance}</option>
          </select>
          <select name="available" defaultValue={p.available ?? ""} aria-label={e.availability} className={sel}>
            <option value="">{e.availability}</option>
            <option value="today">{e.availToday}</option>
            <option value="week">{e.availWeek}</option>
          </select>
          {p.lat !== undefined && <input type="hidden" name="lat" value={p.lat} />}
          {p.lng !== undefined && <input type="hidden" name="lng" value={p.lng} />}
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <Button type="submit">{e.apply}</Button>
            <Link href={`/${locale}/explore`} className="inline-flex h-11 items-center rounded-xl px-4 font-semibold hover:bg-border/60">{e.reset}</Link>
            <LocateButton label={e.useLocation} errorLabel={e.locationDenied} />
          </div>
        </form>

        <p className="mt-6 text-muted" role="status">{total} {e.results}</p>
        {items.length ? (
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.map((b) => <BusinessCard key={b.id} b={b} locale={locale} t={t} />)}</div>
        ) : <p className="mt-10 text-center text-muted">{e.empty}</p>}

        {pages > 1 && (
          <nav className="mt-8 flex items-center justify-center gap-4" aria-label="pagination">
            {p.page > 1 ? <Link href={link(p.page - 1)} className="font-semibold text-accent">{e.prev}</Link> : <span className="text-muted">{e.prev}</span>}
            <span>{e.page} {p.page} / {pages}</span>
            {p.page < pages ? <Link href={link(p.page + 1)} className="font-semibold text-accent">{e.next}</Link> : <span className="text-muted">{e.next}</span>}
          </nav>
        )}
      </main>
      <SiteFooter t={t} />
    </>
  );
}
