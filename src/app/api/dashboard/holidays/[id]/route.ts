import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { removeHoliday } from "@/server/services/business-admin";

export const DELETE = route<undefined, { id: string }>({}, async (_i, req, { id }) => {
  const { business } = await dashCtx(req);
  await removeHoliday(business.id, id);
});
