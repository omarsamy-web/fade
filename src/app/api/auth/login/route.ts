import { route, startSession } from "@/server/http";
import { loginSchema } from "@/server/schemas";
import { loginWithEmail } from "@/server/services/auth";

export const POST = route({ schema: loginSchema, limit: { key: "login", max: 10, windowMs: 15 * 60_000 } }, async (input) => {
  const user = await loginWithEmail(input.email, input.password);
  return startSession(user);
});
