/** Port for sending SMS. Real gateway adapters (e.g. Vonage/Twilio/local Egyptian aggregators) implement this. */
export interface SmsProvider {
  send(to: string, text: string): Promise<void>;
}

/** Dev adapter: logs to console and records messages (used by tests). Never use in production. */
export class DevSmsProvider implements SmsProvider {
  static sent: { to: string; text: string }[] = [];
  async send(to: string, text: string) {
    DevSmsProvider.sent.push({ to, text });
    if (process.env.NODE_ENV !== "test") console.info(`[dev-sms] to=${to} text=${text}`);
  }
}

let provider: SmsProvider | undefined;
export function getSmsProvider(): SmsProvider {
  if (provider) return provider;
  if (process.env.SMS_PROVIDER === "http") {
    const { SMS_API_URL: url, SMS_API_KEY: apiKey, SMS_SENDER: sender } = process.env;
    if (!url || !apiKey) throw new Error("SMS_API_URL and SMS_API_KEY are required for SMS_PROVIDER=http");
    return (provider = new HttpSmsProvider({ url, apiKey, sender }));
  }
  if (process.env.NODE_ENV === "production" && process.env.SMS_PROVIDER !== "dev") throw new Error("SMS_PROVIDER must be set to a real provider in production");
  return (provider = new DevSmsProvider());
}
export const setSmsProvider = (p: SmsProvider) => { provider = p; };

/**
 * Generic HTTP SMS adapter: POSTs {to, text} as JSON with a bearer key to SMS_API_URL.
 * Egyptian gateways differ in request shape; adapt this class to the chosen gateway's API.
 * Unit-tested with a mocked fetch only; not verified against any live gateway.
 */
export class HttpSmsProvider implements SmsProvider {
  constructor(private cfg: { url: string; apiKey: string; sender?: string; fetchImpl?: typeof fetch }) {}
  async send(to: string, text: string) {
    const res = await (this.cfg.fetchImpl ?? fetch)(this.cfg.url, {
      method: "POST",
      headers: { authorization: `Bearer ${this.cfg.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ to, text, ...(this.cfg.sender ? { sender: this.cfg.sender } : {}) }),
    });
    if (!res.ok) throw new Error(`SMS send failed: ${res.status}`);
  }
}
