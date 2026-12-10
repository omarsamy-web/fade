import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { listReviews } from "@/server/services/admin";

export const GET = route({ mutating: false }, async (_i, req) => {
  await requireAdmin();
  const q = new URL(req.url).searchParams;
  return { items: await listReviews({ reportedOnly: q.get("reported") === "1", page: Math.max(1, Number(q.get("page")) || 1) }) };
});
