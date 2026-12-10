import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { listTransactions } from "@/server/services/admin";

export const GET = route({ mutating: false }, async (_i, req) => {
  await requireAdmin();
  return { items: await listTransactions(Math.max(1, Number(new URL(req.url).searchParams.get("page")) || 1)) };
});
