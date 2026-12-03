import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionary";
import { redirect } from "next/navigation";
import { currentUser } from "./http";
import { homePath, isStaff } from "./roles";

/** Resolve locale param, dictionary and session user for a page. */
export async function pageContext(params: Promise<{ locale: string }>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return { locale: locale as Locale, t: getDictionary(locale), user: await currentUser() };
}

/** Public/customer pages: guests and customers only. Owners and admins live in their own portal and are sent back to it. */
export async function customerPageContext(params: Promise<{ locale: string }>) {
  const ctx = await pageContext(params);
  if (ctx.user && isStaff(ctx.user.role)) redirect(homePath(ctx.user.role, ctx.locale));
  return ctx;
}
