import type { Locale } from "@/i18n/config";

const tag = (l: Locale) => (l === "ar" ? "ar-EG" : "en-EG");

/** Format an amount in EGP. */
export function formatEGP(amount: number, locale: Locale): string {
  return new Intl.NumberFormat(tag(locale), {
    style: "currency",
    currency: "EGP",
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

export function formatDateTime(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(tag(locale), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Cairo",
  }).format(date);
}
