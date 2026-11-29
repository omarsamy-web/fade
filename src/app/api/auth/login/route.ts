import { route, setSessionCookie, clientIp } from "@/server/http";
import { loginSchema } from "@/server/schemas";
import { loginWithEmail } from "@/server/services/auth";
import { createSession } from "@/server/auth/session";

export const POST = route({ schema: loginSchema, limit: { key: "login", max: 10, windowMs: 15 * 60_000 } }, async (input) => {
  const user = await loginWithEmail(input.email, input.password);
  const s = await createSession(user.id, { ip: await clientIp() });
  await setSessionCookie(s.token, s.expiresAt);
  return { user: { id: user.id, name: user.name, role: user.role } };
});
