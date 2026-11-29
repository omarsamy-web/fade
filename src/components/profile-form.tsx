"use client";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function ProfileForm({ initial, labels }: { initial: { name: string; savedPhone: string }; labels: { name: string; phone: string; save: string; saved: string; invalidPhone: string; error: string } }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setMsg(null);
    try {
      await api("/api/account/profile", "PATCH", { name: f.get("name"), savedPhone: (f.get("savedPhone") as string) || null });
      setMsg({ ok: true, text: labels.saved });
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message === "VALIDATION" ? labels.invalidPhone : labels.error });
    } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <Input name="name" label={labels.name} defaultValue={initial.name} required minLength={2} />
      <Input name="savedPhone" label={labels.phone} defaultValue={initial.savedPhone} dir="ltr" inputMode="tel" />
      <Button type="submit" loading={busy}>{labels.save}</Button>
      {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-success" : "text-danger"}>{msg.text}</p>}
    </form>
  );
}
