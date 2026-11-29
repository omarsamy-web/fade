import { db } from "../db";
import { getSmsProvider } from "../providers/sms";
import { getWhatsAppProvider } from "../providers/whatsapp";
import { formatDateTime } from "@/lib/format";

export type BookingEvent = "created" | "pending" | "confirmed" | "cancelled" | "rejected" | "rescheduled" | "completed";
type Lang = "ar" | "en";

/** Bilingual copy. Keep short: the same text is used for in-app, SMS and WhatsApp template parameters. */
const COPY: Record<BookingEvent, Record<Lang, (p: { shop: string; when: string }) => string>> = {
  created: { ar: ({ shop, when }) => `تم تأكيد حجزك في ${shop} يوم ${when}.`, en: ({ shop, when }) => `Your booking at ${shop} on ${when} is confirmed.` },
  pending: { ar: ({ shop, when }) => `تم استلام طلب حجزك في ${shop} يوم ${when} وفي انتظار التأكيد.`, en: ({ shop, when }) => `We received your booking request at ${shop} on ${when}; it awaits confirmation.` },
  confirmed: { ar: ({ shop, when }) => `${shop} أكد حجزك يوم ${when}.`, en: ({ shop, when }) => `${shop} confirmed your booking on ${when}.` },
  cancelled: { ar: ({ shop, when }) => `تم إلغاء حجزك في ${shop} يوم ${when}.`, en: ({ shop, when }) => `Your booking at ${shop} on ${when} was cancelled.` },
  rejected: { ar: ({ shop, when }) => `للأسف ${shop} لم يقبل طلب الحجز يوم ${when}.`, en: ({ shop, when }) => `Sorry, ${shop} could not accept your booking on ${when}.` },
  rescheduled: { ar: ({ shop, when }) => `تم تغيير موعدك في ${shop} إلى ${when}.`, en: ({ shop, when }) => `Your booking at ${shop} was moved to ${when}.` },
  completed: { ar: ({ shop }) => `شكراً لزيارتك ${shop}! قيّم تجربتك من حسابك.`, en: ({ shop }) => `Thanks for visiting ${shop}! Rate your visit from your account.` },
};
const OWNER_COPY: Partial<Record<BookingEvent, (p: { name: string; when: string }) => string>> = {
  created: ({ name, when }) => `حجز جديد: ${name} يوم ${when} / New booking: ${name} on ${when}`,
  pending: ({ name, when }) => `طلب حجز جديد بانتظار تأكيدك: ${name} يوم ${when} / New booking request to confirm: ${name} on ${when}`,
  cancelled: ({ name, when }) => `تم إلغاء حجز ${name} يوم ${when} / Booking cancelled: ${name} on ${when}`,
  rescheduled: ({ name, when }) => `تم تغيير موعد ${name} إلى ${when} / Booking moved: ${name} to ${when}`,
};

export interface Delivery { channel: "IN_APP" | "WHATSAPP" | "SMS"; ok: boolean; error?: string }

/** Send to one phone: WhatsApp first, SMS fallback. Returns what happened per channel. */
export async function sendToPhone(phone: string, template: string, lang: Lang, text: string, params: string[]): Promise<Delivery[]> {
  const out: Delivery[] = [];
  const wa = getWhatsAppProvider();
  if (wa) {
    try { await wa.send({ to: phone, template, language: lang, params }); out.push({ channel: "WHATSAPP", ok: true }); return out; }
    catch (e) { out.push({ channel: "WHATSAPP", ok: false, error: String(e) }); }
  }
  try { await getSmsProvider().send(phone, text); out.push({ channel: "SMS", ok: true }); }
  catch (e) { out.push({ channel: "SMS", ok: false, error: String(e) }); }
  return out;
}

/**
 * Notify everyone affected by a booking event. Best effort: never throws, because a failed
 * message must not fail or roll back a booking. Each external delivery is recorded as a Notification row.
 */
export async function bookingEvent(event: BookingEvent, appointmentId: string): Promise<void> {
  try {
    const a = await db.appointment.findUnique({
      where: { id: appointmentId },
      include: { business: { select: { id: true, ownerId: true, nameAr: true, nameEn: true, whatsapp: true, phone: true } }, customer: { select: { id: true, locale: true } } },
    });
    if (!a) return;
    const lang: Lang = a.customer?.locale === "en" ? "en" : "ar";
    const shop = lang === "ar" ? a.business.nameAr : a.business.nameEn;
    const when = formatDateTime(a.startAt, lang);
    const text = COPY[event][lang]({ shop, when });
    const tasks: Promise<unknown>[] = [];

    if (a.customerId) tasks.push(db.notification.create({ data: { userId: a.customerId, channel: "IN_APP", title: "fade", body: text, sentAt: new Date() } }));
    if (event !== "completed" || a.customerId) {
      tasks.push((async () => {
        const res = await sendToPhone(a.customerPhone, `booking_${event}`, lang, text, [shop, when]);
        if (a.customerId) await Promise.all(res.map((d) => db.notification.create({ data: { userId: a.customerId!, channel: d.channel, title: "fade", body: d.ok ? text : `[failed] ${text}`, sentAt: d.ok ? new Date() : null } })));
      })());
    }
    const ownerText = OWNER_COPY[event]?.({ name: a.customerName, when });
    if (ownerText && a.source === "ONLINE") {
      tasks.push(db.notification.create({ data: { userId: a.business.ownerId, channel: "IN_APP", title: "fade", body: ownerText, sentAt: new Date() } }));
      tasks.push(sendToPhone(a.business.whatsapp ?? a.business.phone, `owner_${event}`, "ar", ownerText, [a.customerName, when]));
    }
    const results = await Promise.allSettled(tasks);
    for (const r of results) if (r.status === "rejected") console.error("notification task failed", r.reason);
  } catch (e) {
    console.error("bookingEvent failed", e);
  }
}
