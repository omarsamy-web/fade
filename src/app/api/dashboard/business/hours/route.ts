import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { hoursSchema } from "@/server/schemas";
import { setBusinessHours } from "@/server/services/business-admin";

export const PUT = route({ schema: hoursSchema }, async (i, req) => {
  const { user, business } = await dashCtx(req);
  await setBusinessHours(business.id, i.hours, user.id);
});
