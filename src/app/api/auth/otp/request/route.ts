import { route } from "@/server/http";
import { otpRequestSchema } from "@/server/schemas";
import { requestOtp } from "@/server/services/auth";

export const POST = route({ schema: otpRequestSchema, limit: { key: "otp-req", max: 10, windowMs: 3600_000 } }, async (i) => {
  await requestOtp(i.phone);
});
