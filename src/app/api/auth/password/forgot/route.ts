import { route } from "@/server/http";
import { forgotSchema } from "@/server/schemas";
import { requestPasswordReset } from "@/server/services/auth";
import { env } from "@/server/env";

// Always responds identically so account existence is not leaked.
// Email delivery adapter is not implemented yet (phase 8): in dev the link is logged.
export const POST = route({ schema: forgotSchema, limit: { key: "forgot", max: 5, windowMs: 3600_000 } }, async (i) => {
  const token = await requestPasswordReset(i.email);
  if (token && process.env.NODE_ENV !== "production") console.info(`[dev-mail] reset link: ${env().APP_URL}/reset-password?token=${token}`);
});
