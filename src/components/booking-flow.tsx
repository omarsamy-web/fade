"use client";
import { useMemo, useState } from "react";
import type { Dictionary } from "@/i18n/dictionary";
import { api, ApiError } from "@/lib/api";
import { formatDateTime, formatEGP } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { SlotPicker, type Slot } from "./slot-picker";
import { Button, ButtonLink } from "./ui/button";
import { Card } from "./ui/card";
import { Input } from "./ui/input";

export interface FlowService { id: string; name: string; price: number; durationMin: number; discountPrice: number | null }
export interface FlowBarber { id: string; name: string; serviceIds: string[] }

export function BookingFlow({ business, services, barbers, user, locale, t, maxAdvanceDays, preselect, onlinePayment = false }: {
  business: { id: string; slug: string; name: string };
  services: FlowService[]; barbers: FlowBarber[];
  user: { name: string; phone: string } | null; locale: Locale; t: Dictionary; maxAdvanceDays: number; preselect?: string; onlinePayment?: boolean;
}) {
  const b = t.book;
  const [step, setStep] = useState(1);
  const [picked, setPicked] = useState<string[]>(preselect && services.some((s) => s.id === preselect) ? [preselect] : []);
  const [barberId, setBarberId] = useState("any");
  const [slot, setSlot] = useState<Slot | null>(null);
  const [details, setDetails] = useState({ name: user?.name ?? "", phone: user?.phone ?? "", notes: "", coupon: "" });
  const [method, setMethod] = useState<"CASH" | "ONLINE">("CASH");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ status: string } | null>(null);

  const chosen = services.filter((s) => picked.includes(s.id));
  const eligible = useMemo(() => barbers.filter((br) => picked.every((id) => br.serviceIds.includes(id))), [barbers, picked]);
  const total = chosen.reduce((s, x) => s + (x.discountPrice ?? x.price), 0);
  const minutes = chosen.reduce((s, x) => s + x.durationMin, 0);
  const barberName = (id: string) => barbers.find((x) => x.id === id)?.name ?? "";
  const resolvedBarber = slot ? (barberId === "any" ? slot.barberIds[0] : barberId) : barberId;

  const errText = (e: unknown) => {
    const x = e as ApiError;
    if (x.detail === "SLOT_UNAVAILABLE") return b.slotTaken;
    if (x.detail === "INVALID_COUPON") return b.invalidCoupon;
    if (x.detail === "ONLINE_PAYMENT_UNAVAILABLE") return b.onlineUnavailable;
    if (x.message === "VALIDATION") return t.auth.invalidPhone;
    return t.common.error;
  };

  async function confirm() {
    if (!slot) return;
    setBusy(true); setErr(null);
    try {
      const r = await api<{ status: string; redirectUrl: string | null }>("/api/bookings", "POST", {
        businessId: business.id, serviceIds: picked, barberId, startAt: slot.startAt,
        customerName: details.name, customerPhone: details.phone, notes: details.notes || undefined, couponCode: details.coupon || undefined, paymentMethod: method,
      });
      if (r.redirectUrl) { window.location.assign(r.redirectUrl); return; } // hosted checkout; slot is held for 15 minutes
      setDone(r);
    } catch (e) {
      setErr(errText(e));
      if ((e as ApiError).detail === "SLOT_UNAVAILABLE") { setSlot(null); setStep(3); }
    } finally { setBusy(false); }
  }

  if (done) {
    return (
      <Card className="space-y-3 p-6 text-center">
        <p className="text-4xl">✓</p>
        <h2 className="text-2xl font-extrabold">{b.done}</h2>
        <p>{done.status === "PENDING" ? b.donePending : b.doneConfirmed}</p>
        {slot && <p className="text-muted">{formatDateTime(new Date(slot.startAt), locale)}</p>}
        <ButtonLink href={`/${locale}/account`} size="lg">{b.viewBookings}</ButtonLink>
      </Card>
    );
  }

  const steps = [b.s1, b.s2, b.s3, b.s4, b.s5];
  return (
    <div className="space-y-5">
      <ol className="flex items-center gap-2" aria-label={b.title}>
        {steps.map((s, i) => (
          <li key={s} aria-current={step === i + 1 ? "step" : undefined} className="flex flex-1 flex-col items-center gap-1 text-center">
            <span className={`grid size-8 place-items-center rounded-full text-sm font-bold ${i + 1 < step ? "bg-success text-white" : i + 1 === step ? "bg-accent text-accent-foreground" : "bg-border text-muted"}`}>{i + 1 < step ? "✓" : i + 1}</span>
            <span className={`hidden text-xs sm:block ${i + 1 === step ? "font-semibold" : "text-muted"}`}>{s}</span>
          </li>
        ))}
      </ol>
      <p className="text-sm text-muted sm:hidden">{b.step} {step}/5 — {steps[step - 1]}</p>

      <Card className="space-y-4 p-5">
        {step === 1 && (
          <>
            <ul className="divide-y divide-border">
              {services.map((s) => (
                <li key={s.id}>
                  <label className="flex cursor-pointer items-center gap-3 py-3">
                    <input type="checkbox" className="size-5 accent-[var(--accent)]" checked={picked.includes(s.id)}
                      onChange={(e) => { setPicked(e.target.checked ? [...picked, s.id] : picked.filter((x) => x !== s.id)); setSlot(null); setBarberId("any"); }} />
                    <span className="flex-1"><span className="font-semibold">{s.name}</span><span className="block text-sm text-muted">{s.durationMin} {b.min}</span></span>
                    <span className="font-bold">{formatEGP(s.discountPrice ?? s.price, locale)}</span>
                  </label>
                </li>
              ))}
            </ul>
            {picked.length === 0 && <p className="text-sm text-muted">{b.selectService}</p>}
          </>
        )}
        {step === 2 && (
          <div className="space-y-2" role="radiogroup" aria-label={b.s2}>
            {[{ id: "any", name: b.anyBarber }, ...eligible].map((br) => (
              <label key={br.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${barberId === br.id ? "border-accent bg-accent/10" : "border-border"}`}>
                <input type="radio" name="barber" checked={barberId === br.id} onChange={() => { setBarberId(br.id); setSlot(null); }} className="accent-[var(--accent)]" />
                <span className="font-semibold">{br.name}</span>
              </label>
            ))}
            {eligible.length === 0 && <p className="text-danger">{t.common.empty}</p>}
          </div>
        )}
        {step === 3 && (
          <SlotPicker slug={business.slug} serviceIds={picked} barberId={barberId} locale={locale} maxAdvanceDays={maxAdvanceDays}
            selected={slot?.startAt} onPick={setSlot} labels={{ date: b.date, noSlots: b.noSlots, loading: b.loadingSlots, error: t.common.error }} />
        )}
        {step === 4 && (
          <>
            <Input label={b.name} value={details.name} onChange={(e) => setDetails({ ...details, name: e.target.value })} required minLength={2} autoComplete="name" />
            <Input label={b.phone} value={details.phone} onChange={(e) => setDetails({ ...details, phone: e.target.value })} required dir="ltr" inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" />
            <Input label={b.notes} value={details.notes} onChange={(e) => setDetails({ ...details, notes: e.target.value })} maxLength={500} />
            <Input label={b.coupon} value={details.coupon} onChange={(e) => setDetails({ ...details, coupon: e.target.value })} dir="ltr" />
          </>
        )}
        {step === 5 && slot && (
          <dl className="space-y-2">
            {chosen.map((s) => (<div key={s.id} className="flex justify-between"><dt>{s.name} <span className="text-sm text-muted">({s.durationMin} {b.min})</span></dt><dd>{formatEGP(s.discountPrice ?? s.price, locale)}</dd></div>))}
            <div className="flex justify-between text-muted"><dt>{b.with}</dt><dd>{resolvedBarber ? barberName(resolvedBarber) : b.anyBarber}</dd></div>
            <div className="flex justify-between text-muted"><dt>{b.date}</dt><dd>{formatDateTime(new Date(slot.startAt), locale)}</dd></div>
            <div className="flex justify-between text-muted"><dt>{b.duration}</dt><dd>{minutes} {b.min}</dd></div>
            <div className="flex justify-between border-t border-border pt-2 text-lg font-extrabold"><dt>{b.total}</dt><dd>{formatEGP(total, locale)}</dd></div>
            {onlinePayment ? (
              <fieldset className="space-y-2 border-t border-border pt-3"><legend className="mb-1 text-sm font-semibold">{b.payMethod}</legend>
                {(["CASH", "ONLINE"] as const).map((m) => (
                  <label key={m} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${method === m ? "border-accent bg-accent/10" : "border-border"}`}>
                    <input type="radio" name="pay" checked={method === m} onChange={() => setMethod(m)} className="accent-[var(--accent)]" />
                    <span>{m === "CASH" ? b.payAtShop : b.payOnline}</span>
                  </label>))}
              </fieldset>
            ) : <p className="text-sm text-muted">{b.payAtShop}</p>}
            {!user && <p className="rounded-xl bg-accent/10 p-3 text-sm">{b.loginFirst}</p>}
          </dl>
        )}
        {err && <p role="alert" className="text-danger">{err}</p>}
      </Card>

      {picked.length > 0 && step < 5 && (
        <div className="sticky bottom-3 z-10 flex items-center justify-between rounded-2xl border border-border bg-surface/95 px-4 py-3 shadow-card backdrop-blur" role="status">
          <span className="text-sm text-muted">{picked.length} · {minutes} {b.min}</span>
          <span className="font-bold">{formatEGP(total, locale)}</span>
        </div>
      )}
      <div className="flex justify-between gap-3">
        <Button variant="ghost" disabled={step === 1} onClick={() => { setErr(null); setStep(step - 1); }}>{b.back}</Button>
        {step < 5 ? (
          <Button onClick={() => { setErr(null); setStep(step + 1); }}
            disabled={(step === 1 && picked.length === 0) || (step === 2 && eligible.length === 0) || (step === 3 && !slot) || (step === 4 && (details.name.trim().length < 2 || details.phone.trim().length < 8))}>
            {b.next}
          </Button>
        ) : user ? (
          <Button onClick={confirm} loading={busy}>{b.confirm}</Button>
        ) : (
          <ButtonLink href={`/${locale}/login?next=/${locale}/b/${business.slug}/book`}>{b.signIn}</ButtonLink>
        )}
      </div>
    </div>
  );
}
