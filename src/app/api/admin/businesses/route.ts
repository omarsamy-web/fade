import type { VerificationStatus } from "@prisma/client";
import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { listBusinesses, PAGE } from "@/server/services/admin";

const V: VerificationStatus[] = ["PENDING", "APPROVED", "REJECTED"];

export const GET = route({ mutating: false }, async (_i, req) => {
  await requireAdmin();
  const q = new URL(req.url).searchParams;
  const page = Math.max(1, Number(q.get("page")) || 1);
  return { ...(await listBusinesses({ verification: V.find((x) => x === q.get("verification")), page })), page, pageSize: PAGE };
});
