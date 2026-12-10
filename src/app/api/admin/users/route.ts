import type { Role, UserStatus } from "@prisma/client";
import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { listUsers, PAGE } from "@/server/services/admin";

const ROLES: Role[] = ["CUSTOMER", "BARBER", "OWNER", "ADMIN"];
const STATUSES: UserStatus[] = ["ACTIVE", "SUSPENDED"];

export const GET = route({ mutating: false }, async (_i, req) => {
  await requireAdmin();
  const q = new URL(req.url).searchParams;
  const page = Math.max(1, Number(q.get("page")) || 1);
  const r = await listUsers({ q: q.get("q")?.slice(0, 80) || undefined, role: ROLES.find((x) => x === q.get("role")), status: STATUSES.find((x) => x === q.get("status")), page });
  return { ...r, page, pageSize: PAGE };
});
