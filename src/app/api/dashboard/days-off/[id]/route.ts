import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { removeDayOff } from "@/server/services/business-admin";

export const DELETE = route<undefined, { id: string }>({}, async (_i, req, { id }) => {
  const { business } = await dashCtx(req);
  await removeDayOff(business.id, id);
});
