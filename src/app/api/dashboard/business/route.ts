import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { businessPatchSchema } from "@/server/schemas";
import { updateBusiness } from "@/server/services/business-admin";
import { dashBusiness } from "@/server/services/read";

export const GET = route({ mutating: false }, async (_i, req) => dashBusiness((await dashCtx(req)).business.id));

export const PATCH = route({ schema: businessPatchSchema }, async (i, req) => {
  const { user, business } = await dashCtx(req);
  await updateBusiness(business.id, i, user.id);
});
