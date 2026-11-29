import { createHmac, timingSafeEqual } from "node:crypto";
import type { ChargeRequest, ChargeResult, PaymentEvent, PaymentProvider } from "./index";

/**
 * Paymob Accept adapter (card iframe flow): auth token → order → payment key → hosted iframe.
 * Webhook authenticity: HMAC-SHA512 over the documented concatenation of transaction fields.
 *
 * STATUS: implemented from Paymob's public documentation and unit-tested with mocked HTTP and
 * self-generated HMAC vectors only. It has NOT been exercised against Paymob's sandbox, so field
 * names/ordering must be verified with real sandbox credentials before going live. Refunds are not
 * implemented (handled manually in the Paymob dashboard).
 */
export class PaymobProvider implements PaymentProvider {
  readonly name = "paymob";
  constructor(private cfg: { apiKey: string; integrationId: number; iframeId: string; hmacSecret: string; baseUrl?: string; fetchImpl?: typeof fetch }) {}
  private get base() { return this.cfg.baseUrl ?? "https://accept.paymob.com/api"; }
  private async post<T>(path: string, body: unknown): Promise<T> {
    const res = await (this.cfg.fetchImpl ?? fetch)(`${this.base}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`Paymob ${path} failed: ${res.status}`);
    return (await res.json()) as T;
  }
  async createCharge(r: ChargeRequest): Promise<ChargeResult> {
    const cents = Math.round(r.amount * 100);
    const { token: auth } = await this.post<{ token: string }>("/auth/tokens", { api_key: this.cfg.apiKey });
    const order = await this.post<{ id: number }>("/ecommerce/orders", { auth_token: auth, delivery_needed: false, amount_cents: cents, currency: "EGP", merchant_order_id: r.paymentId, items: [] });
    const [first, ...rest] = r.customer.name.trim().split(/\s+/);
    const key = await this.post<{ token: string }>("/acceptance/payment_keys", {
      auth_token: auth, amount_cents: cents, expiration: 3600, order_id: order.id, currency: "EGP", integration_id: this.cfg.integrationId,
      billing_data: { first_name: first || "NA", last_name: rest.join(" ") || "NA", phone_number: r.customer.phone, email: r.customer.email || "na@example.com", apartment: "NA", floor: "NA", street: "NA", building: "NA", shipping_method: "NA", postal_code: "NA", city: "NA", country: "EG", state: "NA" },
    });
    return { providerRef: String(order.id), redirectUrl: `${this.base}/acceptance/iframes/${this.cfg.iframeId}?payment_token=${key.token}` };
  }

  /** Field order is lexicographic per Paymob's transaction-callback documentation. */
  static hmacString(o: Record<string, unknown>): string {
    const g = (path: string) => path.split(".").reduce<unknown>((a, k) => (a as Record<string, unknown> | undefined)?.[k], o);
    const fields = ["amount_cents", "created_at", "currency", "error_occured", "has_parent_transaction", "id", "integration_id", "is_3d_secure", "is_auth", "is_capture", "is_refunded", "is_standalone_payment", "is_voided", "order.id", "owner", "pending", "source_data.pan", "source_data.sub_type", "source_data.type", "success"];
    return fields.map((f) => String(g(f) ?? "")).join("");
  }
  parseWebhook(rawBody: string, query: URLSearchParams): PaymentEvent {
    const body = JSON.parse(rawBody) as { type?: string; obj?: Record<string, unknown> };
    const obj = body.obj;
    const given = query.get("hmac") ?? "";
    if (!obj) throw new Error("bad payload");
    const expected = createHmac("sha512", this.cfg.hmacSecret).update(PaymobProvider.hmacString(obj)).digest("hex");
    if (given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) throw new Error("bad signature");
    const order = obj.order as { id?: number } | undefined;
    const status = obj.pending === true ? "PENDING" : obj.success === true ? "PAID" : "FAILED";
    return { providerRef: order?.id !== undefined ? String(order.id) : undefined, status, amount: typeof obj.amount_cents === "number" ? obj.amount_cents / 100 : undefined };
  }
}
