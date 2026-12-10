import type { ComplaintStatus } from "@prisma/client";
import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { listComplaints } from "@/server/services/admin";

const S: ComplaintStatus[] = ["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"];

export const GET = route({ mutating: false }, async (_i, req) => {
  await requireAdmin();
  return { items: await listComplaints(S.find((x) => x === new URL(req.url).searchParams.get("status"))) };
});
