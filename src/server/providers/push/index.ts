import { createSign } from "node:crypto";

export interface PushMessage {
  title: string;
  body: string;
  /** String-only payload delivered to the app (e.g. `route` to open on tap). */
  data?: Record<string, string>;
}

/** Port for mobile push. `send` returns the tokens the provider says are permanently invalid (to be deleted). */
export interface PushProvider {
  readonly name: string;
  send(tokens: string[], msg: PushMessage): Promise<{ invalidTokens: string[] }>;
}

/** Dev adapter: logs and records pushes (used by tests). */
export class DevPushProvider implements PushProvider {
  readonly name = "dev";
  static sent: { token: string; msg: PushMessage }[] = [];
  async send(tokens: string[], msg: PushMessage) {
    for (const token of tokens) DevPushProvider.sent.push({ token, msg });
    if (process.env.NODE_ENV !== "test") console.info(`[dev-push] to=${tokens.length} device(s) ${msg.title}: ${msg.body}`);
    return { invalidTokens: [] };
  }
}

export interface FcmCredentials { projectId: string; clientEmail: string; privateKey: string }

/** Parses a Firebase service-account JSON (raw or base64). */
export function parseServiceAccount(raw: string): FcmCredentials {
  const text = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
  const j = JSON.parse(text) as { project_id?: string; client_email?: string; private_key?: string };
  if (!j.project_id || !j.client_email || !j.private_key) throw new Error("FCM service account JSON needs project_id, client_email and private_key");
  return { projectId: j.project_id, clientEmail: j.client_email, privateKey: j.private_key.replace(/\\n/g, "\n") };
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

/**
 * Firebase Cloud Messaging HTTP v1 adapter. Authenticates with a service account (self-signed RS256 JWT exchanged
 * for an OAuth access token, cached until shortly before expiry). Tested with mocked HTTP and a generated key only;
 * verify against your Firebase project before launch.
 */
export class FcmPushProvider implements PushProvider {
  readonly name = "fcm";
  private access: { token: string; exp: number } | null = null;
  constructor(private cfg: FcmCredentials & { fetchImpl?: typeof fetch; nowMs?: () => number }) {}

  private get fetch() { return this.cfg.fetchImpl ?? fetch; }
  private now() { return this.cfg.nowMs?.() ?? Date.now(); }

  /** Signed JWT assertion for Google's OAuth token endpoint. Exposed for tests. */
  assertion(): string {
    const iat = Math.floor(this.now() / 1000);
    const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claims = b64url(JSON.stringify({ iss: this.cfg.clientEmail, scope: SCOPE, aud: TOKEN_URL, iat, exp: iat + 3600 }));
    const sig = createSign("RSA-SHA256").update(`${head}.${claims}`).sign(this.cfg.privateKey);
    return `${head}.${claims}.${b64url(sig)}`;
  }

  private async accessToken(): Promise<string> {
    if (this.access && this.access.exp - 60_000 > this.now()) return this.access.token;
    const res = await this.fetch(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: this.assertion() }).toString(),
    });
    if (!res.ok) throw new Error(`FCM auth failed: ${res.status}`);
    const j = (await res.json()) as { access_token: string; expires_in: number };
    this.access = { token: j.access_token, exp: this.now() + j.expires_in * 1000 };
    return j.access_token;
  }

  async send(tokens: string[], msg: PushMessage) {
    if (!tokens.length) return { invalidTokens: [] };
    const bearer = await this.accessToken();
    const url = `https://fcm.googleapis.com/v1/projects/${this.cfg.projectId}/messages:send`;
    const invalidTokens: string[] = [];
    await Promise.all(tokens.map(async (token) => {
      const res = await this.fetch(url, {
        method: "POST",
        headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: msg.title, body: msg.body },
            data: msg.data ?? {},
            android: { priority: "HIGH", notification: { channel_id: "bookings", sound: "default" } },
            apns: { payload: { aps: { sound: "default" } } },
          },
        }),
      });
      if (res.ok) return;
      const err = (await res.json().catch(() => ({}))) as { error?: { status?: string; details?: { errorCode?: string }[] } };
      const code = err.error?.details?.find((d) => d.errorCode)?.errorCode;
      // The app was uninstalled or the token rotated: the token will never work again.
      if (res.status === 404 || code === "UNREGISTERED") invalidTokens.push(token);
      else console.error(`FCM send failed: ${res.status} ${err.error?.status ?? ""} ${code ?? ""}`);
    }));
    return { invalidTokens };
  }
}

let provider: PushProvider | null | undefined;
/** `PUSH_PROVIDER`: `fcm` (needs FCM_SERVICE_ACCOUNT), `dev` (default outside production) or `none` (default in production). */
export function getPushProvider(): PushProvider | null {
  if (provider !== undefined) return provider;
  const kind = process.env.PUSH_PROVIDER ?? (process.env.NODE_ENV === "production" ? "none" : "dev");
  if (kind === "fcm") {
    const raw = process.env.FCM_SERVICE_ACCOUNT;
    if (!raw) throw new Error("FCM_SERVICE_ACCOUNT is required for PUSH_PROVIDER=fcm");
    return (provider = new FcmPushProvider(parseServiceAccount(raw)));
  }
  if (kind === "dev") {
    if (process.env.NODE_ENV === "production") throw new Error("PUSH_PROVIDER=dev is not allowed in production");
    return (provider = new DevPushProvider());
  }
  return (provider = null);
}
export const setPushProvider = (p: PushProvider | null) => { provider = p; };
