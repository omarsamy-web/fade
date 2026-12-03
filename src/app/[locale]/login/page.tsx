import Link from "next/link";
import { redirect } from "next/navigation";
import { pageContext } from "@/server/page-helpers";
import { AuthForm } from "@/components/auth-forms";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string }> }) {
  const { locale, t, user } = await pageContext(params);
  const { next } = await searchParams;
  if (user) redirect(`/${locale}/account`);
  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} switchPath="/login" />
      <main className="mx-auto max-w-md px-4 py-12">
        <Card className="space-y-5 p-6">
          <h1 className="text-2xl font-extrabold">{t.auth.loginTitle}</h1>
          <AuthForm mode="login" locale={locale} t={t.auth} next={next} />
          <p className="text-sm text-muted">{t.auth.noAccount} <Link className="font-semibold text-accent-strong" href={`/${locale}/register`}>{t.nav.register}</Link></p>
        </Card>
      </main>
      <SiteFooter t={t} />
    </>
  );
}
