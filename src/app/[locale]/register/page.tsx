import Link from "next/link";
import { redirect } from "next/navigation";
import { homePath } from "@/server/roles";
import { customerPageContext } from "@/server/page-helpers";
import { AuthForm } from "@/components/auth-forms";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Create account", robots: { index: false } };

export default async function RegisterPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ owner?: string }> }) {
  const { locale, t, user } = await customerPageContext(params);
  const { owner } = await searchParams;
  if (user) redirect(homePath(user.role, locale));
  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} switchPath="/register" />
      <main className="mx-auto max-w-md px-4 py-12">
        <Card className="space-y-5 p-6">
          <h1 className="text-2xl font-extrabold">{t.auth.registerTitle}</h1>
          <AuthForm mode="register" locale={locale} t={t.auth} owner={owner === "1"} />
          <p className="text-sm text-muted">{t.auth.haveAccount} <Link className="font-semibold text-accent-strong" href={`/${locale}/login`}>{t.nav.signIn}</Link></p>
        </Card>
      </main>
      <SiteFooter t={t} />
    </>
  );
}
