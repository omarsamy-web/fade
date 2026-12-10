import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { serviceSchema } from "@/server/schemas";
import { createService } from "@/server/services/business-admin";
import { dashServices } from "@/server/services/read";

export const GET = route({ mutating: false }, async (_i, req) => dashServices((await dashCtx(req)).business.id));

export const POST = route({ schema: serviceSchema }, async (i, req) => {
  const { user, business } = await dashCtx(req);
  const s = await createService(business.id, i, user.id);
  return { id: s.id };
});
