import type { z } from "zod";
import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { dayOffSchema } from "@/server/schemas";
import { addDayOff } from "@/server/services/business-admin";

export const POST = route<z.infer<typeof dayOffSchema>, { id: string }>({ schema: dayOffSchema }, async (i, req, { id }) => {
  const { business } = await dashCtx(req);
  return { id: (await addDayOff(business.id, id, new Date(i.startAt), new Date(i.endAt), i.reason)).id };
});
