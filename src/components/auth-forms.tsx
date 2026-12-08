"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Dictionary } from "@/i18n/dictionary";
import { api } from "@/lib/api";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

const errorKey = (code: string, t: Dictionary["auth"]): string => {
  const map: Record<string, string> = { INVALID_CREDENTIALS: t.invalidCreds, OTP_INVALID: t.invalidOtp, CONFLICT: t.exists, RATE_LIMITED: t.tooMany, VALIDATION: t.invalidPhone };
  return map[code] ?? code;
};

const HOME: Record<string, string> = { ADMIN: "admin", OWNER: "dashboard" };

/** Honour ?next= only inside the user's own portal; otherwise land on the role's home. */
function destination(next: string | undefined, locale: string, role?: string) {
  const home = `/${locale}/${HOME[role ?? ""] ?? "account"}`;
  if (!next || !next.startsWith(`/${locale}/`) || next.startsWith("//")) return home;
  const portal = next.split("/")[2] ?? "";
  const mine = role === "ADMIN" ? portal === "admin" : role === "OWNER" ? portal === "dashboard" : portal !== "admin" && portal !== "dashboard";
  return mine ? next : home;
}

export function AuthForm({ mode, locale, t, next, owner }: { mode: "login" | "register"; locale: string; t: Dictionary["auth"]; next?: string; owner?: boolean }) {
  const router = useRouter();
  const [method, setMethod] = useState<"email" | "phone">("email");
  const [otpSent, setOtpSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<{ user?: { role?: string } } | unknown>, done?: () => void) {
    setBusy(true); setErr(null); setInfo(null);
    try {
      const res = (await fn()) as { user?: { role?: string } } | undefined;
      if (done) done();
      else { router.push(destination(next, locale, res?.user?.role)); router.refresh(); }
    }
    catch (e) { setErr(errorKey((e as Error).message, t)); }
    finally { setBusy(false); }
  }

  function onEmail(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = Object.fromEntries(f) as Record<string, string>;
    void run(() => api(mode === "login" ? "/api/auth/login" : "/api/auth/register", "POST", mode === "login" ? { email: body.email, password: body.password } : { ...body, phone: body.phone || undefined, role: f.get("owner") ? "OWNER" : "CUSTOMER" }));
  }
  function onPhone(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    if (!otpSent) void run(() => api("/api/auth/otp/request", "POST", { phone: f.phone }), () => { setOtpSent(true); setInfo(t.codeSent); });
    else void run(() => api("/api/auth/otp/verify", "POST", { phone: f.phone, code: f.code, name: f.name || undefined }));
  }

  return (
    <div className="space-y-4">
      {method === "email" ? (
        <form onSubmit={onEmail} className="space-y-4">
          {mode === "register" && <Input name="name" label={t.name} required minLength={2} autoComplete="name" />}
          <Input name="email" type="email" label={t.email} required autoComplete="email" dir="ltr" />
          {mode === "register" && <Input name="phone" label={t.phone} autoComplete="tel" dir="ltr" inputMode="tel" />}
          <Input name="password" type="password" label={t.password} required minLength={mode === "register" ? 8 : 1} autoComplete={mode === "login" ? "current-password" : "new-password"} dir="ltr" />
          {mode === "register" && (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="owner" defaultChecked={owner} /> {t.iAmOwner}</label>
          )}
          <Button type="submit" loading={busy} className="w-full">{t.submit}</Button>
        </form>
      ) : (
        <form onSubmit={onPhone} className="space-y-4">
          <Input name="phone" label={t.phone} required inputMode="tel" dir="ltr" autoComplete="tel" />
          {otpSent && (<>
            <Input name="code" label={t.code} required pattern="\d{6}" inputMode="numeric" autoComplete="one-time-code" dir="ltr" />
            <Input name="name" label={t.name} autoComplete="name" />
          </>)}
          <Button type="submit" loading={busy} className="w-full">{otpSent ? t.verify : t.sendCode}</Button>
        </form>
      )}
      {info && <p role="status" className="text-sm text-success">{info}</p>}
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      <button type="button" className="text-sm text-accent-strong underline" onClick={() => { setMethod(method === "email" ? "phone" : "email"); setErr(null); setOtpSent(false); }}>
        {method === "email" ? t.usePhone : t.useEmail}
      </button>
    </div>
  );
}
