import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { dirOf, isLocale, locales } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionary";
import { Cairo } from "next/font/google";
import { BottomNav } from "@/components/bottom-nav";
import "../globals.css";

const cairo = Cairo({ subsets: ["arabic", "latin"], weight: ["400", "600", "700", "800", "900"], variable: "--font-cairo", display: "swap" });

export const generateStaticParams = () => locales.map((locale) => ({ locale }));

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getDictionary(locale);
  return {
    title: { default: `${t.brand} — ${t.tagline}`, template: `%s | ${t.brand}` },
    description: t.hero.subtitle,
    icons: { icon: "/icon.svg", apple: "/brand/fade-app-icon.svg" },
    alternates: { languages: { ar: "/ar", en: "/en" } },
  };
}

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  return (
    <html lang={locale} dir={dirOf(locale)} className={cairo.variable}>
      <body className="min-h-dvh pb-16 md:pb-0">{children}<BottomNav locale={locale} labels={{ home: t.nav.home, explore: t.nav.explore, bookings: t.nav.bookings, profile: t.nav.profile }} /></body>
    </html>
  );
}
