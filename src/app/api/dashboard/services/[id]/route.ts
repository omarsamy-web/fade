import type { z } from "zod";
import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { servicePatchSchema } from "@/server/schemas";
import { deleteService, updateService } from "@/server/services/business-admin";

type P = { id: string };
export const PATCH = route<z.infer<typeof servicePatchSchema>, P>({ schema: servicePatchSchema }, async (i, req, { id }) => {
  const { user, business } = await dashCtx(req);
  await updateService(business.id, id, i, user.id);
});
export const DELETE = route<undefined, P>({}, async (_i, req, { id }) => {
  const { user, business } = await dashCtx(req);
  return deleteService(business.id, id, user.id);
});
