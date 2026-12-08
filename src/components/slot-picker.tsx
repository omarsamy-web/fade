"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { controlClass } from "./ui/control";

export type Slot = { startAt: string; barberIds: string[] };
type Labels = { date: string; noSlots: string; loading: string; error: string };

const cairoToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
const addDays = (d: string, n: number) => { const x = new Date(d + "T00:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

/** Date input + grid of bookable times (shown in Cairo time) fetched from the availability API. */
export function SlotPicker({ slug, serviceIds, barberId, locale, maxAdvanceDays, labels, selected, onPick }: {
  slug: string; serviceIds: string[]; barberId: string; locale: string; maxAdvanceDays: number; labels: Labels; selected?: string; onPick: (slot: Slot) => void;
}) {
  const today = cairoToday();
  const [date, setDate] = useState(today);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [err, setErr] = useState(false);
  const key = serviceIds.join(",");

  useEffect(() => {
    let live = true;
    setSlots(null); setErr(false);
    api<{ slots: Slot[] }>(`/api/businesses/${slug}/availability?date=${date}&serviceIds=${key}&barberId=${barberId}`, "GET")
      .then((r) => live && setSlots(r.slots))
      .catch(() => live && setErr(true));
    return () => { live = false; };
  }, [slug, date, key, barberId]);

  const fmt = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-EG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Cairo" });
  return (
    <div className="space-y-4">
      <label className="block text-sm font-medium">{labels.date}
        <input type="date" value={date} min={today} max={addDays(today, maxAdvanceDays)} onChange={(e) => e.target.value && setDate(e.target.value)} className={`${controlClass} mt-1`} />
      </label>
      {err ? <p role="alert" className="text-danger">{labels.error}</p> : slots === null ? <p className="text-muted" role="status">{labels.loading}</p> : slots.length === 0 ? <p className="text-muted">{labels.noSlots}</p> : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {slots.map((s) => (
            <li key={s.startAt}>
              <button type="button" onClick={() => onPick(s)} aria-pressed={selected === s.startAt}
                className={`h-11 w-full rounded-xl border text-sm font-semibold transition ${selected === s.startAt ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface hover:border-accent"}`}>
                {fmt.format(new Date(s.startAt))}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
