import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { serviceSchema } from "@/server/schemas";
import { createService } from "@/server/services/business-admin";

export const POST = route({ schema: serviceSchema }, async (i, req) => {
  const { user, business } = await dashCtx(req);
  const s = await createService(business.id, i, user.id);
  return { id: s.id };
});
