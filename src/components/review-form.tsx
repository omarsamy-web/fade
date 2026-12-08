"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Dictionary } from "@/i18n/dictionary";
import { api, ApiError } from "@/lib/api";
import { Button } from "./ui/button";
import { selectClass, textareaClass } from "@/components/ui/control";

export function ReviewForm({ appointmentId, t }: { appointmentId: string; t: Dictionary }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setMsg(null);
    try {
      await api("/api/reviews", "POST", { appointmentId, rating: Number(f.get("rating")), comment: (f.get("comment") as string) || undefined });
      setMsg({ ok: true, text: t.community.thanks }); router.refresh();
    } catch (err) { setMsg({ ok: false, text: (err as ApiError).detail === "ALREADY_REVIEWED" ? t.community.already : t.common.error }); }
    finally { setBusy(false); }
  }
  if (!open) return <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>{t.community.leaveReview}</Button>;
  return (
    <form onSubmit={submit} className="mt-2 w-full space-y-2">
      <label className="block text-sm font-medium">{t.community.rating}
        <select name="rating" defaultValue="5" className={`${selectClass} mt-1 sm:w-40`}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)}</option>)}</select></label>
      <textarea name="comment" maxLength={1000} placeholder={t.community.comment} className={textareaClass} rows={2} />
      <div className="flex items-center gap-3"><Button type="submit" size="sm" loading={busy}>{t.community.submit}</Button>{msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-success" : "text-danger"}>{msg.text}</p>}</div>
    </form>
  );
}
