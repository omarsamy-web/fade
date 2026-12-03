import { ButtonLink } from "@/components/ui/button";

/** Locale is unknown here (not-found receives no params), so show both languages. */
export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col items-center gap-4 px-4 py-24 text-center">
      <p className="text-6xl font-black text-accent-strong" aria-hidden>404</p>
      <h1 className="text-xl font-extrabold">الصفحة غير موجودة · Page not found</h1>
      <div className="flex gap-3">
        <ButtonLink href="/ar" hrefLang="ar">الرئيسية</ButtonLink>
        <ButtonLink href="/en" hrefLang="en" variant="secondary">Home</ButtonLink>
      </div>
    </main>
  );
}
