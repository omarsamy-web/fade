"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Dictionary } from "@/i18n/dictionary";
import { api, ApiError } from "@/lib/api";
import { SlotPicker } from "./slot-picker";
import { Button } from "./ui/button";

export function ManageBooking({ id, slug, serviceIds, barberId, locale, maxAdvanceDays, t }: {
  id: string; slug: string; serviceIds: string[]; barberId: string; locale: string; maxAdvanceDays: number; t: Dictionary;
}) {
  const b = t.book;
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "cancel" | "resched">("idle");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const fail = (e: unknown) => {
    const d = (e as ApiError).detail;
    setMsg({ ok: false, text: d === "WITHIN_CANCEL_WINDOW" ? b.withinWindow : d === "SLOT_UNAVAILABLE" ? b.slotTaken : d === "NOT_MODIFIABLE" || d === "ALREADY_STARTED" ? b.notModifiable : t.common.error });
  };
  async function run(path: string, body: unknown, ok: string) {
    setBusy(true); setMsg(null);
    try { await api(path, "POST", body); setMsg({ ok: true, text: ok }); setMode("idle"); router.refresh(); }
    catch (e) { fail(e); } finally { setBusy(false); }
  }

  return (
    <div className="mt-2 w-full space-y-3">
      {mode === "idle" && (
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => setMode("resched")}>{b.reschedule}</Button>
          <Button size="sm" variant="ghost" onClick={() => setMode("cancel")}>{b.cancel}</Button>
        </div>
      )}
      {mode === "cancel" && (
        <div className="flex flex-wrap items-center gap-2">
          <span>{b.cancelConfirm}</span>
          <Button size="sm" variant="danger" loading={busy} onClick={() => run(`/api/bookings/${id}/cancel`, {}, b.cancelled)}>{b.yes}</Button>
          <Button size="sm" variant="ghost" onClick={() => setMode("idle")}>{b.no}</Button>
        </div>
      )}
      {mode === "resched" && (
        <div className="space-y-2">
          <SlotPicker slug={slug} serviceIds={serviceIds} barberId={barberId} locale={locale} maxAdvanceDays={maxAdvanceDays}
            labels={{ date: b.date, noSlots: b.noSlots, loading: b.loadingSlots, error: t.common.error }}
            onPick={(s) => run(`/api/bookings/${id}/reschedule`, { startAt: s.startAt }, b.moved)} />
          <Button size="sm" variant="ghost" onClick={() => setMode("idle")}>{b.back}</Button>
        </div>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-success" : "text-danger"}>{msg.text}</p>}
    </div>
  );
}
