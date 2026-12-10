import { route, startSession } from "@/server/http";
import { registerSchema } from "@/server/schemas";
import { registerWithEmail } from "@/server/services/auth";

export const POST = route({ schema: registerSchema, limit: { key: "register", max: 10, windowMs: 3600_000 } }, async (input) => {
  const user = await registerWithEmail(input);
  return startSession(user);
});
