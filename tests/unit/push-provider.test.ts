import { generateKeyPairSync, createVerify } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { FcmPushProvider, parseServiceAccount } from "@/server/providers/push";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
const creds = { projectId: "fade-test", clientEmail: "push@fade-test.iam.gserviceaccount.com", privateKey };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("FcmPushProvider", () => {
  it("signs a valid RS256 service-account assertion", () => {
    const p = new FcmPushProvider({ ...creds, nowMs: () => 1_800_000_000_000 });
    const [h, c, s] = p.assertion().split(".");
    expect(JSON.parse(Buffer.from(h, "base64url").toString())).toEqual({ alg: "RS256", typ: "JWT" });
    const claims = JSON.parse(Buffer.from(c, "base64url").toString());
    expect(claims).toMatchObject({ iss: creds.clientEmail, aud: "https://oauth2.googleapis.com/token", scope: "https://www.googleapis.com/auth/firebase.messaging", iat: 1_800_000_000, exp: 1_800_003_600 });
    expect(createVerify("RSA-SHA256").update(`${h}.${c}`).verify(publicKey, Buffer.from(s, "base64url"))).toBe(true);
  });

  it("sends one v1 message per token, caches the access token, and reports unregistered tokens", async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      if (u.startsWith("https://oauth2.googleapis.com/token")) return json(200, { access_token: "at-1", expires_in: 3600 });
      const body = JSON.parse(String(init?.body));
      expect(u).toBe("https://fcm.googleapis.com/v1/projects/fade-test/messages:send");
      expect((init?.headers as Record<string, string>).authorization).toBe("Bearer at-1");
      expect(body.message).toMatchObject({ notification: { title: "fade", body: "hi" }, data: { route: "/bookings" }, android: { notification: { channel_id: "bookings" } } });
      if (body.message.token === "dead-token") return json(404, { error: { status: "NOT_FOUND", details: [{ errorCode: "UNREGISTERED" }] } });
      if (body.message.token === "bad-payload") return json(400, { error: { status: "INVALID_ARGUMENT" } });
      return json(200, { name: "projects/fade-test/messages/1" });
    }) as unknown as typeof fetch;
    vi.spyOn(console, "error").mockImplementation(() => {});
    const p = new FcmPushProvider({ ...creds, fetchImpl });
    const r1 = await p.send(["good-token", "dead-token", "bad-payload"], { title: "fade", body: "hi", data: { route: "/bookings" } });
    expect(r1.invalidTokens).toEqual(["dead-token"]); // a payload error must not delete the token
    await p.send(["good-token"], { title: "fade", body: "hi", data: { route: "/bookings" } });
    const authCalls = (fetchImpl as unknown as { mock: { calls: unknown[][] } }).mock.calls.filter((c) => String(c[0]).includes("oauth2")).length;
    expect(authCalls).toBe(1);
  });

  it("fails loudly when auth is rejected", async () => {
    const p = new FcmPushProvider({ ...creds, fetchImpl: (async () => json(401, {})) as unknown as typeof fetch });
    await expect(p.send(["t".repeat(30)], { title: "a", body: "b" })).rejects.toThrow("FCM auth failed");
  });

  it("parses raw and base64 service-account JSON", () => {
    const raw = JSON.stringify({ project_id: "p", client_email: "e@x", private_key: "-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n" });
    expect(parseServiceAccount(raw).privateKey).toContain("\nabc\n");
    expect(parseServiceAccount(Buffer.from(raw).toString("base64")).projectId).toBe("p");
    expect(() => parseServiceAccount("{}")).toThrow();
  });
});
