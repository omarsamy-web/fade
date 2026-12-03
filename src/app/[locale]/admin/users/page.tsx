import type { Role } from "@prisma/client";
import { formatDateTime } from "@/lib/format";
import { adminPage } from "@/server/admin-page";
import { PAGE, listUsers } from "@/server/services/admin";
import { AdminShell, Pager } from "@/components/dash/admin-shell";
import { ActionButton } from "@/components/dash/forms";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { controlClass, selectClass } from "@/components/ui/control";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export const metadata = { title: "Users", robots: { index: false } };
export const dynamic = "force-dynamic";
const ROLES: Role[] = ["CUSTOMER", "BARBER", "OWNER", "ADMIN"];

export default async function UsersPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string; role?: string; page?: string }> }) {
  const { locale, t, user } = await adminPage(params);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const role = ROLES.find((r) => r === sp.role);
  const { items, total } = await listUsers({ q: sp.q?.slice(0, 80), role, page });
  const href = (p: number) => `/${locale}/admin/users?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(role ? { role } : {}), page: String(p) })}`;
  return (
    <AdminShell locale={locale} t={t} user={user} active="users">
      <form className="flex flex-wrap gap-2" method="get">
        <input name="q" defaultValue={sp.q} placeholder={t.admin.search} className={cn(controlClass, "w-auto")} />
        <select name="role" defaultValue={role ?? ""} className={cn(selectClass, "w-auto")}><option value="">{t.admin.allRoles}</option>{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
        <button className={buttonClass("secondary", "sm")}>OK</button><span className="self-center text-muted">{total}</span>
      </form>
      <Card className="divide-y divide-border">
        {items.map((u) => (
          <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
            <div><p className="font-semibold">{u.name} <Badge>{u.role}</Badge> {u.status === "SUSPENDED" && <Badge tone="danger">{u.status}</Badge>}</p>
              <p className="text-sm text-muted"><span dir="ltr">{u.email ?? ""} {u.phone ?? ""}</span> · {formatDateTime(u.createdAt, locale)}</p></div>
            {u.role !== "ADMIN" && u.id !== user.id && (u.status === "ACTIVE"
              ? <ActionButton url={`/api/admin/users/${u.id}`} method="POST" body={{ status: "SUSPENDED" }} label={t.admin.suspend} variant="danger" errorLabel={t.common.error} confirmLabel={`${t.admin.suspend}?`} patch />
              : <ActionButton url={`/api/admin/users/${u.id}`} method="POST" body={{ status: "ACTIVE" }} label={t.admin.activate} variant="primary" errorLabel={t.common.error} patch />)}
          </div>
        ))}
      </Card>
      <Pager href={href} page={page} hasNext={total > page * PAGE} t={t} />
    </AdminShell>
  );
}
