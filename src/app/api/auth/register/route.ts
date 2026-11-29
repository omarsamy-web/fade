import { route, setSessionCookie, clientIp } from "@/server/http";
import { registerSchema } from "@/server/schemas";
import { registerWithEmail } from "@/server/services/auth";
import { createSession } from "@/server/auth/session";

export const POST = route({ schema: registerSchema, limit: { key: "register", max: 10, windowMs: 3600_000 } }, async (input) => {
  const user = await registerWithEmail(input);
  const s = await createSession(user.id, { ip: await clientIp() });
  await setSessionCookie(s.token, s.expiresAt);
  return { user: { id: user.id, name: user.name, role: user.role } };
});
