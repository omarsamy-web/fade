/** Port for business-initiated WhatsApp messages. */
export interface WhatsAppMessage {
  to: string; // E.164
  /** Pre-approved template name registered with Meta (business-initiated messages require templates). */
  template: string;
  language: "ar" | "en";
  /** Positional template body parameters. */
  params: string[];
}
export interface WhatsAppProvider {
  send(m: WhatsAppMessage): Promise<void>;
}

/** Dev adapter: records and logs messages. Never use in production. */
export class DevWhatsAppProvider implements WhatsAppProvider {
  static sent: WhatsAppMessage[] = [];
  async send(m: WhatsAppMessage) {
    DevWhatsAppProvider.sent.push(m);
    if (process.env.NODE_ENV !== "test") console.info(`[dev-whatsapp] ${m.to} ${m.template}/${m.language} ${JSON.stringify(m.params)}`);
  }
}

/**
 * WhatsApp Business Cloud API (Meta Graph) template sender.
 * Implemented against Meta's documented request shape and unit-tested with a mocked fetch only.
 * NOT verified against a live WhatsApp Business account: that needs an approved business, phone number id, token and approved templates.
 */
export class WhatsAppCloudProvider implements WhatsAppProvider {
  constructor(private cfg: { phoneNumberId: string; token: string; apiVersion?: string; fetchImpl?: typeof fetch }) {}
  async send(m: WhatsAppMessage) {
    const f = this.cfg.fetchImpl ?? fetch;
    const res = await f(`https://graph.facebook.com/${this.cfg.apiVersion ?? "v20.0"}/${this.cfg.phoneNumberId}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${this.cfg.token}`, "content-type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: m.to.replace(/^\+/, ""),
        type: "template",
        template: { name: m.template, language: { code: m.language }, components: [{ type: "body", parameters: m.params.map((text) => ({ type: "text", text })) }] },
      }),
    });
    if (!res.ok) throw new Error(`WhatsApp send failed: ${res.status}`);
  }
}

let provider: WhatsAppProvider | undefined;
export function getWhatsAppProvider(): WhatsAppProvider | null {
  if (provider) return provider;
  const kind = process.env.WHATSAPP_PROVIDER ?? (process.env.NODE_ENV === "production" ? "none" : "dev");
  if (kind === "cloud") {
    const { WHATSAPP_PHONE_NUMBER_ID: phoneNumberId, WHATSAPP_TOKEN: token } = process.env;
    if (!phoneNumberId || !token) throw new Error("WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_TOKEN are required for WHATSAPP_PROVIDER=cloud");
    return (provider = new WhatsAppCloudProvider({ phoneNumberId, token }));
  }
  if (kind === "dev") return (provider = new DevWhatsAppProvider());
  return null;
}
export const setWhatsAppProvider = (p: WhatsAppProvider | null) => { provider = p ?? undefined; if (!p) process.env.WHATSAPP_PROVIDER = "none"; };
