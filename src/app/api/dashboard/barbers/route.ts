import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { barberSchema } from "@/server/schemas";
import { createBarber } from "@/server/services/business-admin";
import { dashTeam } from "@/server/services/read";

export const GET = route({ mutating: false }, async (_i, req) => dashTeam((await dashCtx(req)).business.id));

export const POST = route({ schema: barberSchema }, async (i, req) => {
  const { user, business } = await dashCtx(req);
  return { id: (await createBarber(business.id, i, user.id)).id };
});
