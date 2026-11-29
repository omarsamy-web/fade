import { env } from "../../env";
import { FawryProvider } from "./fawry";
import { MockPaymentProvider } from "./mock";
import { PaymobProvider } from "./paymob";

export interface ChargeRequest {
  paymentId: string;
  amount: number; // EGP
  description: string;
  customer: { name: string; phone: string; email?: string | null };
  /** Where the customer should land after paying (hosted-checkout providers). */
  returnUrl: string;
}
export interface ChargeResult {
  providerRef: string;
  /** Hosted checkout / instructions page for the customer. */
  redirectUrl: string;
}
export interface PaymentEvent {
  /** Provider's reference for the charge (matches Payment.providerRef), when available. */
  providerRef?: string;
  /** Our payment id, when the provider echoes it back. */
  paymentId?: string;
  status: "PAID" | "FAILED" | "PENDING";
  amount?: number;
}

export interface PaymentProvider {
  readonly name: string;
  createCharge(r: ChargeRequest): Promise<ChargeResult>;
  /** Verify authenticity and normalise a webhook. MUST throw on a bad signature. */
  parseWebhook(rawBody: string, query: URLSearchParams, headers: Headers): PaymentEvent;
  /** Optional: providers without API refunds leave this undefined and refunds are handled manually. */
  refund?(providerRef: string, amount: number): Promise<void>;
}

let provider: PaymentProvider | null | undefined;

/** Selected by PAYMENT_PROVIDER = none | mock | paymob | fawry. Cash-at-shop never needs a provider. */
export function getPaymentProvider(): PaymentProvider | null {
  if (provider !== undefined) return provider;
  const kind = process.env.PAYMENT_PROVIDER ?? (process.env.NODE_ENV === "production" ? "none" : "mock");
  const e = process.env;
  if (kind === "mock") {
    if (process.env.NODE_ENV === "production") throw new Error("PAYMENT_PROVIDER=mock is not allowed in production");
    return (provider = new MockPaymentProvider(env().APP_URL));
  }
  if (kind === "paymob") {
    const need = ["PAYMOB_API_KEY", "PAYMOB_INTEGRATION_ID", "PAYMOB_IFRAME_ID", "PAYMOB_HMAC_SECRET"] as const;
    for (const k of need) if (!e[k]) throw new Error(`${k} is required for PAYMENT_PROVIDER=paymob`);
    return (provider = new PaymobProvider({ apiKey: e.PAYMOB_API_KEY!, integrationId: Number(e.PAYMOB_INTEGRATION_ID), iframeId: e.PAYMOB_IFRAME_ID!, hmacSecret: e.PAYMOB_HMAC_SECRET! }));
  }
  if (kind === "fawry") {
    const need = ["FAWRY_MERCHANT_CODE", "FAWRY_SECURE_KEY"] as const;
    for (const k of need) if (!e[k]) throw new Error(`${k} is required for PAYMENT_PROVIDER=fawry`);
    return (provider = new FawryProvider({ merchantCode: e.FAWRY_MERCHANT_CODE!, secureKey: e.FAWRY_SECURE_KEY!, baseUrl: e.FAWRY_BASE_URL, appUrl: env().APP_URL }));
  }
  return (provider = null);
}
export const setPaymentProvider = (p: PaymentProvider | null) => { provider = p; };
export const resetPaymentProvider = () => { provider = undefined; };
