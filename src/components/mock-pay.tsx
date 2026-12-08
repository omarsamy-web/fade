"use client";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { Button } from "./ui/button";

/** Development-only payment simulator, used with PAYMENT_PROVIDER=mock. */
export function MockPay({ reference, amount, locale, labels }: { reference: string; amount: string; locale: string; labels: { pay: string; fail: string; paid: string; failed: string; account: string; error: string } }) {
  const [state, setState] = useState<"idle" | "PAID" | "FAILED" | "error">("idle");
  const [busy, setBusy] = useState(false);
  async function go(status: "PAID" | "FAILED") {
    setBusy(true);
    try { await api(`/api/payments/mock/${reference}`, "POST", { status }); setState(status); } catch { setState("error"); } finally { setBusy(false); }
  }
  if (state === "PAID" || state === "FAILED")
    return (<div className="space-y-3 text-center"><p className="text-lg font-bold">{state === "PAID" ? labels.paid : labels.failed}</p><Link className="font-semibold text-accent-strong underline" href={`/${locale}/account`}>{labels.account}</Link></div>);
  return (
    <div className="space-y-3 text-center">
      <p className="text-3xl font-extrabold" dir="ltr">{amount}</p>
      <div className="flex justify-center gap-3"><Button loading={busy} onClick={() => go("PAID")}>{labels.pay}</Button><Button variant="ghost" disabled={busy} onClick={() => go("FAILED")}>{labels.fail}</Button></div>
      {state === "error" && <p role="alert" className="text-danger">{labels.error}</p>}
    </div>
  );
}
