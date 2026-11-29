import type { Locale } from "./config";

/** Pick the localized variant of a bilingual DB field pair, e.g. loc(biz, "name", "ar") → biz.nameAr. */
export function loc<K extends string>(obj: Record<string, unknown>, key: K, locale: Locale): string {
  const suffix = locale === "ar" ? "Ar" : "En";
  const primary = obj[`${key}${suffix}`];
  const fallback = obj[`${key}${locale === "ar" ? "En" : "Ar"}`];
  return (typeof primary === "string" && primary) || (typeof fallback === "string" ? fallback : "");
}
