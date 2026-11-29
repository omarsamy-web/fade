import type { MetadataRoute } from "next";
import { locales } from "@/i18n/config";
import { db } from "@/server/db";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";

/** Public pages in both languages, with hreflang alternates. Only approved, active businesses are listed. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env().APP_URL;
  const businesses = await db.business.findMany({ where: { isActive: true, verification: "APPROVED" }, select: { slug: true, updatedAt: true }, take: 5000 });
  const alt = (path: string) => ({ languages: Object.fromEntries(locales.map((l) => [l, `${base}/${l}${path}`])) });
  const pages = ["", "/explore"];
  return [
    ...pages.flatMap((p) => locales.map((l) => ({ url: `${base}/${l}${p}`, changeFrequency: "daily" as const, priority: p === "" ? 1 : 0.8, alternates: alt(p) }))),
    ...businesses.flatMap((b) => locales.map((l) => ({ url: `${base}/${l}/b/${b.slug}`, lastModified: b.updatedAt, changeFrequency: "weekly" as const, priority: 0.7, alternates: alt(`/b/${b.slug}`) }))),
  ];
}
