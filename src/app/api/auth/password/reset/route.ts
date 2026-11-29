import { route } from "@/server/http";
import { resetSchema } from "@/server/schemas";
import { resetPassword } from "@/server/services/auth";

export const POST = route({ schema: resetSchema, limit: { key: "reset", max: 10, windowMs: 3600_000 } }, async (i) => {
  await resetPassword(i.token, i.password);
});
