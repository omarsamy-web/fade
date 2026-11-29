import { redirect } from "next/navigation";
import { pageContext } from "./page-helpers";
import { resolveBusiness } from "./services/business-admin";
import { AppError } from "./errors";

/** Shared page guard for dashboard pages: must be signed in as OWNER/ADMIN and have a business (admins pass ?businessId=). */
export async function dashPage(params: Promise<{ locale: string }>, businessId?: string) {
  const ctx = await pageContext(params);
  if (!ctx.user) redirect(`/${ctx.locale}/login?next=/${ctx.locale}/dashboard`);
  if (ctx.user.role !== "OWNER" && ctx.user.role !== "ADMIN") redirect(`/${ctx.locale}`);
  try {
    const { business } = await resolveBusiness(ctx.user, businessId);
    return { ...ctx, business, user: ctx.user, q: businessId ? `?businessId=${businessId}` : "" };
  } catch (e) {
    if (e instanceof AppError && (e.code === "FORBIDDEN" || e.code === "VALIDATION" || e.code === "NOT_FOUND")) return { ...ctx, business: null, user: ctx.user, q: "" };
    throw e;
  }
}
