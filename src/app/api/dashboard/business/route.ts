import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { businessPatchSchema } from "@/server/schemas";
import { updateBusiness } from "@/server/services/business-admin";

export const PATCH = route({ schema: businessPatchSchema }, async (i, req) => {
  const { user, business } = await dashCtx(req);
  await updateBusiness(business.id, i, user.id);
});
