import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../../env";
import type { ChargeRequest, ChargeResult, PaymentEvent, PaymentProvider } from "./index";

/** Development/test provider. Pages under /pay/mock let a developer succeed or fail a payment. Disabled in production. */
export class MockPaymentProvider implements PaymentProvider {
  readonly name = "mock";
  static refunds: { ref: string; amount: number }[] = [];
  constructor(private appUrl: string) {}
  async createCharge(r: ChargeRequest): Promise<ChargeResult> {
    const providerRef = `mock_${r.paymentId}`;
    return { providerRef, redirectUrl: `${this.appUrl}/pay/mock/${providerRef}` };
  }
  static sign(body: string) { return createHmac("sha256", env().AUTH_SECRET).update(body).digest("hex"); }
  parseWebhook(rawBody: string, _q: URLSearchParams, headers: Headers): PaymentEvent {
    const sig = headers.get("x-mock-signature") ?? "";
    const expected = MockPaymentProvider.sign(rawBody);
    if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) throw new Error("bad signature");
    const j = JSON.parse(rawBody) as { providerRef: string; status: "PAID" | "FAILED"; amount?: number };
    return { providerRef: j.providerRef, status: j.status, amount: j.amount };
  }
  async refund(ref: string, amount: number) { MockPaymentProvider.refunds.push({ ref, amount }); }
}
