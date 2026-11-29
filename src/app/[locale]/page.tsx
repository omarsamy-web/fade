import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionary";
import { Button } from "@/components/ui/button";

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  const other = locale === "ar" ? "en" : "ar";
  return (
    <>
      <header className="flex items-center justify-between bg-charcoal px-4 py-4 text-white md:px-10">
        <span className="text-2xl font-extrabold tracking-tight text-accent">{t.brand}</span>
        <nav className="flex items-center gap-4 text-sm">
          <Link href={`/${locale}/design`}>{t.design.title}</Link>
          <Link href={`/${other}`} hrefLang={other}>{t.nav.language}</Link>
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-16 md:py-24">
        <h1 className="text-4xl font-extrabold leading-tight md:text-6xl">{t.hero.title}</h1>
        <p className="mt-4 max-w-xl text-lg text-muted">{t.hero.subtitle}</p>
        <Button className="mt-8" size="lg">{t.hero.search}</Button>
      </main>
    </>
  );
}
