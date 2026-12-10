import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { analytics } from "@/server/services/business-admin";

export const GET = route({ mutating: false }, async (_i, req) => {
  const { business } = await dashCtx(req);
  const days = Math.min(365, Math.max(7, Number(new URL(req.url).searchParams.get("days")) || 30));
  return { days, ...(await analytics(business.id, days)) };
});
