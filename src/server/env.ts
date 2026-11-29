import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  AUTH_SECRET: z.string().min(32),
  APP_URL: z.string().url().default("http://localhost:3000"),
  SMS_PROVIDER: z.enum(["dev", "http"]).default("dev"),
});

let cached: z.infer<typeof schema> | undefined;

/** Validated server environment. Throws on first use if misconfigured; never import from client code. */
export function env() {
  if (cached) return cached;
  const secret = process.env.AUTH_SECRET ?? (process.env.NODE_ENV === "production" ? undefined : "dev-only-secret-dev-only-secret-0000");
  cached = schema.parse({ ...process.env, AUTH_SECRET: secret });
  return cached;
}
