import { NextResponse } from "next/server";
import { getPaymentProvider } from "@/server/providers/payments";
import { applyPaymentEvent } from "@/server/services/payments";
import { rateLimit } from "@/server/security/rate-limit";
import { env } from "@/server/env";
import { clientIp } from "@/server/http";

/**
 * Provider callback. Authenticity comes from the provider's signature, not cookies/Origin,
 * so this route deliberately skips the browser CSRF check. The raw body is needed for signature verification.
 */
async function handle(req: Request, ctx: { params: Promise<{ provider: string }> }) {
  try {
    rateLimit(`pay-hook:${await clientIp()}`, 120, 60_000);
  } catch {
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  }
  const { provider: name } = await ctx.params;
  const provider = getPaymentProvider();
  if (!provider || provider.name !== name) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const raw = await req.text();
  let ev;
  try {
    ev = provider.parseWebhook(raw, new URL(req.url).searchParams, req.headers);
  } catch {
    return NextResponse.json({ error: "BAD_SIGNATURE" }, { status: 401 });
  }
  try {
    const result = await applyPaymentEvent(provider.name, ev);
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    console.error("payment webhook failed", e);
    return NextResponse.json({ error: "INTERNAL" }, { status: 500 }); // non-2xx makes the provider retry
  }
}
export const POST = handle;
/** Paymob also redirects the customer's browser back here with a GET: nothing to process, send them to their bookings. */
export const GET = async () => NextResponse.redirect(new URL("/api/payments/return", env().APP_URL));
