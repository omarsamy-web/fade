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

let provider: SmsProvider = new DevSmsProvider();
export const getSmsProvider = () => provider;
export const setSmsProvider = (p: SmsProvider) => { provider = p; };
