import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { listAuditLogs } from "@/server/services/admin";

export const GET = route({ mutating: false }, async (_i, req) => {
  await requireAdmin();
  const q = new URL(req.url).searchParams;
  return { items: await listAuditLogs({ action: q.get("action")?.slice(0, 60) || undefined, page: Math.max(1, Number(q.get("page")) || 1) }) };
});
