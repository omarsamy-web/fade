import { redirect } from "next/navigation";
import { pageContext } from "./page-helpers";

/** Page guard: only signed-in admins; everyone else is redirected (never rendered). */
export async function adminPage(params: Promise<{ locale: string }>) {
  const ctx = await pageContext(params);
  if (!ctx.user) redirect(`/${ctx.locale}/login?next=/${ctx.locale}/admin`);
  if (ctx.user.role !== "ADMIN") redirect(`/${ctx.locale}`);
  return { ...ctx, user: ctx.user };
}
