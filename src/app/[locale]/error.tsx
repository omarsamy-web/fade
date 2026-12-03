"use client";
import { useParams } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionary";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const { locale } = useParams<{ locale: string }>();
  const t = getDictionary(isLocale(locale) ? locale : "ar");
  return (
    <main className="mx-auto flex w-full max-w-md flex-col items-center gap-4 px-4 py-24 text-center">
      <p className="text-5xl" aria-hidden>⚠</p>
      <h1 className="text-xl font-extrabold">{t.common.error}</h1>
      <Button onClick={reset}>{t.common.retry}</Button>
    </main>
  );
}
