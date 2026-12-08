import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionary";
import { loc } from "@/i18n/loc";
import { formatDateTime, formatEGP } from "@/lib/format";
import { Card } from "./ui/card";

type B = {
  services?: { id: string; nameAr: string; nameEn: string }[];
  distanceKm?: number | null;
  nextAvailableAt?: Date | null;
  slug: string; nameAr: string; nameEn: string; coverUrl: string | null; minPrice: unknown; ratingAvg: unknown; ratingCount: number;
  location: { area: { nameAr: string; nameEn: string; city: { nameAr: string; nameEn: string } } } | null;
};

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** Cover image if set, otherwise a deterministic gradient with the shop initial (no stock photos bundled). */
export function Cover({ b, locale, className = "h-40" }: { b: Pick<B, "nameAr" | "nameEn" | "coverUrl" | "slug">; locale: Locale; className?: string }) {
  if (b.coverUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={b.coverUrl} alt="" loading="lazy" className={`w-full object-cover ${className}`} />;
  }
  const hue = [...b.slug].reduce((a, c) => a + c.charCodeAt(0), 0) % 40 + 15;
  return (
    <div aria-hidden className={`flex w-full items-center justify-center text-5xl font-black text-white/80 ${className}`} style={{ background: `linear-gradient(135deg, hsl(${hue} 35% 38%), #1f1f1f)` }}>
      {loc(b, "name", locale).slice(0, 1)}
    </div>
  );
}

export function BusinessCard({ b, locale, t }: { b: B; locale: Locale; t: Dictionary }) {
  const rating = num(b.ratingAvg) ?? 0;
  const price = num(b.minPrice);
  return (
    <Link href={`/${locale}/b/${b.slug}`} className="group block">
      <Card className="overflow-hidden transition group-hover:-translate-y-0.5">
        <Cover b={b} locale={locale} />
        <div className="space-y-1 p-4">
          <h3 className="font-bold">{loc(b, "name", locale)}</h3>
          {b.location && <p className="text-sm text-muted">{loc(b.location.area, "name", locale)}، {loc(b.location.area.city, "name", locale)}</p>}
          {b.services && b.services.length > 0 && <p className="line-clamp-1 text-xs text-muted">{b.services.map((s) => loc(s, "name", locale)).join(" · ")}</p>}
          {b.nextAvailableAt && <p className="text-xs font-semibold text-success">{t.explore.nextSlot}: {formatDateTime(b.nextAvailableAt, locale)}</p>}
          <div className="flex items-center justify-between text-sm">
            <span>{b.ratingCount > 0 ? `★ ${rating.toFixed(1)} (${b.ratingCount})` : "—"}{b.distanceKm != null && ` · ${b.distanceKm < 10 ? b.distanceKm.toFixed(1) : Math.round(b.distanceKm)} km`}</span>
            {price !== null && <span className="font-semibold text-accent-strong">{t.home.from} {formatEGP(price, locale)}</span>}
          </div>
        </div>
      </Card>
    </Link>
  );
}
