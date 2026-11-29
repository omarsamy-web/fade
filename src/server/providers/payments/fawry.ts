import { createHash, timingSafeEqual } from "node:crypto";
import type { ChargeRequest, ChargeResult, PaymentEvent, PaymentProvider } from "./index";

const money = (n: number) => n.toFixed(2);
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/**
 * Fawry "pay at Fawry" (reference number) adapter: the customer receives a reference number and pays
 * at a Fawry outlet/app; Fawry then calls our webhook.
 *
 * STATUS: implemented from Fawry's public documentation (charge request + SHA-256 signatures) and
 * unit-tested with mocked HTTP and self-generated signatures only. NOT verified against Fawry's
 * staging environment; signature field order must be confirmed with real merchant credentials.
 * Refunds are not implemented (manual).
 */
export class FawryProvider implements PaymentProvider {
  readonly name = "fawry";
  constructor(private cfg: { merchantCode: string; secureKey: string; baseUrl?: string; appUrl: string; fetchImpl?: typeof fetch }) {}
  private get base() { return this.cfg.baseUrl ?? "https://atfawry.fawrystaging.com"; }

  async createCharge(r: ChargeRequest): Promise<ChargeResult> {
    const amount = money(r.amount);
    const signature = sha256(`${this.cfg.merchantCode}${r.paymentId}${""}PAYATFAWRY${amount}${this.cfg.secureKey}`);
    const res = await (this.cfg.fetchImpl ?? fetch)(`${this.base}/ECommerceWeb/Fawry/payments/charge`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({
        merchantCode: this.cfg.merchantCode, merchantRefNum: r.paymentId, customerName: r.customer.name, customerMobile: r.customer.phone.replace(/^\+20/, "0"),
        customerEmail: r.customer.email ?? undefined, paymentMethod: "PAYATFAWRY", amount: Number(amount), description: r.description, currencyCode: "EGP",
        paymentExpiry: Date.now() + 60 * 60 * 1000, chargeItems: [{ itemId: r.paymentId, description: r.description, price: Number(amount), quantity: 1 }], signature,
      }),
    });
    if (!res.ok) throw new Error(`Fawry charge failed: ${res.status}`);
    const j = (await res.json()) as { statusCode?: number; referenceNumber?: string };
    if (j.statusCode !== 200 || !j.referenceNumber) throw new Error("Fawry charge rejected");
    return { providerRef: j.referenceNumber, redirectUrl: `${this.cfg.appUrl}/pay/fawry/${j.referenceNumber}` };
  }

  parseWebhook(rawBody: string): PaymentEvent {
    const b = JSON.parse(rawBody) as Record<string, unknown>;
    const s = (k: string) => (b[k] === undefined || b[k] === null ? "" : String(b[k]));
    const expected = sha256(`${s("fawryRefNumber")}${s("merchantRefNumber")}${money(Number(b.paymentAmount ?? 0))}${money(Number(b.orderAmount ?? 0))}${s("orderStatus")}${s("paymentMethod")}${s("paymentRefrenceNumber")}${this.cfg.secureKey}`);
    const given = s("messageSignature");
    if (given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) throw new Error("bad signature");
    const st = s("orderStatus").toUpperCase();
    return { paymentId: s("merchantRefNumber") || undefined, providerRef: s("fawryRefNumber") || undefined, status: st === "PAID" ? "PAID" : st === "NEW" || st === "UNPAID" ? "PENDING" : "FAILED", amount: b.paymentAmount === undefined || b.paymentAmount === null ? undefined : Number(b.paymentAmount) };
  }
}
