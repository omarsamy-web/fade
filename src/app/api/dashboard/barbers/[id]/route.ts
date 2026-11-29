import type { z } from "zod";
import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { barberPatchSchema } from "@/server/schemas";
import { deleteBarber, updateBarber } from "@/server/services/business-admin";

type P = { id: string };
export const PATCH = route<z.infer<typeof barberPatchSchema>, P>({ schema: barberPatchSchema }, async (i, req, { id }) => {
  const { user, business } = await dashCtx(req);
  await updateBarber(business.id, id, i, user.id);
});
export const DELETE = route<undefined, P>({}, async (_i, req, { id }) => {
  const { user, business } = await dashCtx(req);
  return deleteBarber(business.id, id, user.id);
});
