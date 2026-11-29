import { route, setSessionCookie, clientIp } from "@/server/http";
import { otpVerifySchema } from "@/server/schemas";
import { verifyOtp } from "@/server/services/auth";
import { createSession } from "@/server/auth/session";

export const POST = route({ schema: otpVerifySchema, limit: { key: "otp-verify", max: 20, windowMs: 3600_000 } }, async (i) => {
  const user = await verifyOtp(i.phone, i.code, i.name);
  const s = await createSession(user.id, { ip: await clientIp() });
  await setSessionCookie(s.token, s.expiresAt);
  return { user: { id: user.id, name: user.name, role: user.role } };
});
