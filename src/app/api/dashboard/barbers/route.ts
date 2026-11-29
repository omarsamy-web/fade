import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { barberSchema } from "@/server/schemas";
import { createBarber } from "@/server/services/business-admin";

export const POST = route({ schema: barberSchema }, async (i, req) => {
  const { user, business } = await dashCtx(req);
  return { id: (await createBarber(business.id, i, user.id)).id };
});
