import { route, startSession } from "@/server/http";
import { otpVerifySchema } from "@/server/schemas";
import { verifyOtp } from "@/server/services/auth";

export const POST = route({ schema: otpVerifySchema, limit: { key: "otp-verify", max: 20, windowMs: 3600_000 } }, async (i) => {
  const user = await verifyOtp(i.phone, i.code, i.name);
  return startSession(user);
});
