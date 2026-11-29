import { createHash, createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { FawryProvider } from "@/server/providers/payments/fawry";
import { MockPaymentProvider } from "@/server/providers/payments/mock";
import { PaymobProvider } from "@/server/providers/payments/paymob";
import { WhatsAppCloudProvider } from "@/server/providers/whatsapp";
import { HttpSmsProvider } from "@/server/providers/sms";

const json = (b: unknown, ok = true, status = 200) => ({ ok, status, json: async () => b }) as Response;
const charge = { paymentId: "pay1", amount: 150.5, description: "d", customer: { name: "Mona Ali Hassan", phone: "+201012345678" }, returnUrl: "x" };

describe("Paymob adapter (mocked HTTP, self-generated HMAC vectors)", () => {
  const mk = (fetchImpl: typeof fetch) => new PaymobProvider({ apiKey: "k", integrationId: 7, iframeId: "99", hmacSecret: "sec", fetchImpl });
  it("runs auth → order → payment key and returns the iframe URL", async () => {
    const f = vi.fn().mockResolvedValueOnce(json({ token: "A" })).mockResolvedValueOnce(json({ id: 555 })).mockResolvedValueOnce(json({ token: "PK" }));
    const r = await mk(f as unknown as typeof fetch).createCharge(charge);
    expect(r).toEqual({ providerRef: "555", redirectUrl: "https://accept.paymob.com/api/acceptance/iframes/99?payment_token=PK" });
    const order = JSON.parse(f.mock.calls[1][1].body);
    expect(order.amount_cents).toBe(15050);
    expect(order.merchant_order_id).toBe("pay1");
    expect(JSON.parse(f.mock.calls[2][1].body).integration_id).toBe(7);
  });
  it("propagates upstream failures", async () => {
    const f = vi.fn().mockResolvedValue(json({}, false, 500));
    await expect(mk(f as unknown as typeof fetch).createCharge(charge)).rejects.toThrow("500");
  });
  const obj = { amount_cents: 15050, created_at: "t", currency: "EGP", error_occured: false, has_parent_transaction: false, id: 1, integration_id: 7, is_3d_secure: true, is_auth: false, is_capture: false, is_refunded: false, is_standalone_payment: true, is_voided: false, order: { id: 555 }, owner: 3, pending: false, source_data: { pan: "2346", sub_type: "MasterCard", type: "card" }, success: true };
  const sign = (o: object) => createHmac("sha512", "sec").update(PaymobProvider.hmacString(o as Record<string, unknown>)).digest("hex");
  it("verifies the HMAC and maps statuses", () => {
    const p = mk(vi.fn() as unknown as typeof fetch);
    const body = JSON.stringify({ type: "TRANSACTION", obj });
    expect(p.parseWebhook(body, new URLSearchParams({ hmac: sign(obj) }))).toEqual({ providerRef: "555", status: "PAID", amount: 150.5 });
    const failed = { ...obj, success: false };
    expect(p.parseWebhook(JSON.stringify({ obj: failed }), new URLSearchParams({ hmac: sign(failed) })).status).toBe("FAILED");
  });
  it("rejects a bad or missing signature and tampered payloads", () => {
    const p = mk(vi.fn() as unknown as typeof fetch);
    expect(() => p.parseWebhook(JSON.stringify({ obj }), new URLSearchParams({ hmac: "00" }))).toThrow();
    expect(() => p.parseWebhook(JSON.stringify({ obj }), new URLSearchParams())).toThrow();
    expect(() => p.parseWebhook(JSON.stringify({ obj: { ...obj, amount_cents: 1 } }), new URLSearchParams({ hmac: sign(obj) }))).toThrow();
  });
});

describe("Fawry adapter (mocked HTTP, self-generated signatures)", () => {
  const mk = (fetchImpl: typeof fetch) => new FawryProvider({ merchantCode: "M", secureKey: "K", appUrl: "https://app.test", fetchImpl });
  it("creates a PAYATFAWRY charge with a SHA-256 signature and returns the reference page", async () => {
    const f = vi.fn().mockResolvedValue(json({ statusCode: 200, referenceNumber: "9876" }));
    const r = await mk(f as unknown as typeof fetch).createCharge(charge);
    expect(r).toEqual({ providerRef: "9876", redirectUrl: "https://app.test/pay/fawry/9876" });
    const body = JSON.parse(f.mock.calls[0][1].body);
    expect(body.signature).toBe(createHash("sha256").update("Mpay1PAYATFAWRY150.50K").digest("hex"));
    expect(body.customerMobile).toBe("01012345678");
  });
  it("fails when Fawry rejects", async () => {
    await expect(mk(vi.fn().mockResolvedValue(json({ statusCode: 9901 })) as unknown as typeof fetch).createCharge(charge)).rejects.toThrow();
  });
  const payload = (o: Record<string, unknown>) => {
    const sig = createHash("sha256").update(`${o.fawryRefNumber}${o.merchantRefNumber}${Number(o.paymentAmount).toFixed(2)}${Number(o.orderAmount).toFixed(2)}${o.orderStatus}${o.paymentMethod}${o.paymentRefrenceNumber}K`).digest("hex");
    return JSON.stringify({ ...o, messageSignature: sig });
  };
  const base = { fawryRefNumber: "9876", merchantRefNumber: "pay1", paymentAmount: 150.5, orderAmount: 150.5, orderStatus: "PAID", paymentMethod: "PAYATFAWRY", paymentRefrenceNumber: "r1" };
  it("verifies signatures and maps statuses", () => {
    const p = mk(vi.fn() as unknown as typeof fetch);
    expect(p.parseWebhook(payload(base))).toEqual({ paymentId: "pay1", providerRef: "9876", status: "PAID", amount: 150.5 });
    expect(p.parseWebhook(payload({ ...base, orderStatus: "EXPIRED" })).status).toBe("FAILED");
    expect(p.parseWebhook(payload({ ...base, orderStatus: "UNPAID" })).status).toBe("PENDING");
  });
  it("rejects forged webhooks", () => {
    const p = mk(vi.fn() as unknown as typeof fetch);
    const forged = JSON.parse(payload(base));
    forged.orderStatus = "FAILED"; // tamper after signing
    expect(() => p.parseWebhook(JSON.stringify(forged))).toThrow();
    expect(() => p.parseWebhook(JSON.stringify({ ...base, messageSignature: "x" }))).toThrow();
  });
});

describe("mock provider", () => {
  it("signs and verifies webhooks, rejects bad signatures", () => {
    const p = new MockPaymentProvider("http://x");
    const body = JSON.stringify({ providerRef: "mock_1", status: "PAID", amount: 10 });
    expect(p.parseWebhook(body, new URLSearchParams(), new Headers({ "x-mock-signature": MockPaymentProvider.sign(body) })).status).toBe("PAID");
    expect(() => p.parseWebhook(body, new URLSearchParams(), new Headers({ "x-mock-signature": "nope" }))).toThrow();
  });
});

describe("WhatsApp Cloud adapter (mocked HTTP)", () => {
  it("posts a template message in the Graph API shape", async () => {
    const f = vi.fn().mockResolvedValue(json({}));
    await new WhatsAppCloudProvider({ phoneNumberId: "123", token: "T", fetchImpl: f as unknown as typeof fetch }).send({ to: "+201012345678", template: "booking_created", language: "ar", params: ["A", "B"] });
    expect(f.mock.calls[0][0]).toBe("https://graph.facebook.com/v20.0/123/messages");
    expect(f.mock.calls[0][1].headers.authorization).toBe("Bearer T");
    const b = JSON.parse(f.mock.calls[0][1].body);
    expect(b).toMatchObject({ messaging_product: "whatsapp", to: "201012345678", type: "template", template: { name: "booking_created", language: { code: "ar" } } });
    expect(b.template.components[0].parameters).toEqual([{ type: "text", text: "A" }, { type: "text", text: "B" }]);
  });
  it("throws on non-2xx so the caller can fall back to SMS", async () => {
    const f = vi.fn().mockResolvedValue(json({}, false, 401));
    await expect(new WhatsAppCloudProvider({ phoneNumberId: "1", token: "T", fetchImpl: f as unknown as typeof fetch }).send({ to: "+2010", template: "t", language: "en", params: [] })).rejects.toThrow("401");
  });
});

describe("HTTP SMS adapter", () => {
  it("posts JSON with a bearer key and throws on failure", async () => {
    const f = vi.fn().mockResolvedValueOnce(json({})).mockResolvedValueOnce(json({}, false, 500));
    const p = new HttpSmsProvider({ url: "https://sms.test/send", apiKey: "K", sender: "fade", fetchImpl: f as unknown as typeof fetch });
    await p.send("+201012345678", "hi");
    expect(f.mock.calls[0][1].headers.authorization).toBe("Bearer K");
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ to: "+201012345678", text: "hi", sender: "fade" });
    await expect(p.send("+2010", "x")).rejects.toThrow("500");
  });
});
