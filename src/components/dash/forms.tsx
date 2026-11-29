"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { api, ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";

export type Field =
  | { name: string; label: string; type: "text" | "textarea" | "tel" | "datetime-local" | "date"; value?: string | null; required?: boolean; nullable?: boolean }
  | { name: string; label: string; type: "number"; value?: number | null; required?: boolean; nullable?: boolean; step?: number }
  | { name: string; label: string; type: "select"; value?: string; options: { value: string; label: string }[]; numeric?: boolean }
  | { name: string; label: string; type: "checkbox"; value?: boolean }
  | { name: string; label: string; type: "multi"; value?: string[]; options: { value: string; label: string }[] };

const cls = "h-11 w-full rounded-xl border border-border bg-surface px-3";

/** Maps API error details to a short human message. */
export function describeError(e: unknown, fallback: string) {
  const x = e as ApiError;
  return x.detail && x.detail !== x.message ? `${x.detail}` : fallback;
}

/** Declarative JSON form: submits typed JSON (numbers, booleans, string arrays, empty→null) to an endpoint and refreshes the page. */
export function JsonForm({ fields, url, method = "POST", submitLabel, savedLabel, errorLabel, reset, arrayField, extra }: {
  fields: Field[]; url: string; method?: "POST" | "PATCH" | "PUT"; submitLabel: string; savedLabel: string; errorLabel: string; reset?: boolean;
  /** Move a single value into an array field before sending, e.g. serviceId → serviceIds[]. */
  arrayField?: { from: string; to: string }; extra?: ReactNode;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    let body: Record<string, unknown> = {};
    for (const f of fields) {
      if (f.type === "checkbox") body[f.name] = fd.get(f.name) === "on";
      else if (f.type === "multi") body[f.name] = fd.getAll(f.name).map(String);
      else {
        const raw = String(fd.get(f.name) ?? "").trim();
        if (f.type === "number") body[f.name] = raw === "" ? (f.nullable ? null : undefined) : Number(raw);
        else if (f.type === "select" && f.numeric) body[f.name] = Number(raw);
        else if (f.type === "datetime-local") body[f.name] = raw ? new Date(raw).toISOString() : undefined;
        else body[f.name] = raw === "" ? ("nullable" in f && f.nullable ? null : f.type === "text" || f.type === "textarea" ? "" : undefined) : raw;
      }
    }
    if (arrayField) { body = { ...body, [arrayField.to]: [body[arrayField.from]] }; delete body[arrayField.from]; }
    setBusy(true); setMsg(null);
    try {
      await api(url, method, body);
      setMsg({ ok: true, text: savedLabel });
      if (reset) form.reset();
      router.refresh();
    } catch (err) { setMsg({ ok: false, text: describeError(err, errorLabel) }); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((f) => (
          <label key={f.name} className={`block text-sm font-medium ${f.type === "textarea" || f.type === "multi" ? "sm:col-span-2" : ""}`}>
            {f.type === "checkbox" ? (
              <span className="flex items-center gap-2"><input type="checkbox" name={f.name} defaultChecked={f.value} className="size-5 accent-[var(--accent)]" /> {f.label}</span>
            ) : (
              <>
                <span className="mb-1 block">{f.label}</span>
                {f.type === "textarea" ? <textarea name={f.name} defaultValue={f.value ?? ""} rows={3} className="w-full rounded-xl border border-border bg-surface p-3" />
                  : f.type === "select" ? <select name={f.name} defaultValue={f.value} className={cls}>{f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                  : f.type === "multi" ? (
                    <span className="flex flex-wrap gap-3">{f.options.map((o) => (
                      <span key={o.value} className="flex items-center gap-2 font-normal"><input type="checkbox" name={f.name} value={o.value} defaultChecked={f.value?.includes(o.value)} className="size-4 accent-[var(--accent)]" />{o.label}</span>
                    ))}</span>
                  ) : <input name={f.name} type={f.type} step={f.type === "number" ? (f.step ?? 1) : undefined} defaultValue={f.value ?? ""} required={f.required} className={cls} dir={f.type === "tel" ? "ltr" : undefined} />}
              </>
            )}
          </label>
        ))}
      </div>
      {extra}
      <div className="flex items-center gap-3">
        <Button type="submit" loading={busy}>{submitLabel}</Button>
        {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-success" : "text-danger"}>{msg.text}</p>}
      </div>
    </form>
  );
}

/** One-click API action (status changes, deletes). Optional confirmation prompt is inline, not a browser dialog. */
export function ActionButton({ url, method = "POST", patch, body, label, variant = "secondary", confirmLabel, errorLabel, doneLabel }: {
  url: string; method?: "POST" | "DELETE"; /** send as PATCH instead of POST */ patch?: boolean; body?: unknown; label: string; variant?: "primary" | "secondary" | "ghost" | "danger"; confirmLabel?: string; errorLabel: string; doneLabel?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function run() {
    setBusy(true); setMsg(null);
    try { const r = await api<{ archived?: boolean }>(url, patch ? "PATCH" : method, body); setAsking(false); if (doneLabel && r?.archived !== undefined) setMsg(doneLabel); router.refresh(); }
    catch (e) { setMsg(describeError(e, errorLabel)); setAsking(false); } finally { setBusy(false); }
  }
  if (asking) return (
    <span className="inline-flex items-center gap-2 text-sm">{confirmLabel}
      <Button size="sm" variant="danger" loading={busy} onClick={run}>{label}</Button>
      <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>×</Button>
    </span>
  );
  return (
    <span className="inline-flex items-center gap-2">
      <Button size="sm" variant={variant} loading={busy} onClick={() => (confirmLabel ? setAsking(true) : run())}>{label}</Button>
      {msg && <span role="alert" className="text-xs text-danger">{msg}</span>}
    </span>
  );
}

type Row = { weekday: number; startMin: number; endMin: number };
const toHHMM = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const toMin = (s: string) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };

/** Weekly editor: one range per weekday (API supports several), optionally with one break per weekday. */
export function ScheduleEditor({ url, hours, breaks, withBreaks, days, labels, wrap }: {
  url: string; hours: Row[]; breaks?: Row[]; withBreaks?: boolean; days: string[];
  labels: { closed: string; open: string; close: string; breaks: string; save: string; saved: string; error: string }; wrap?: "hours";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const first = (rows: Row[] | undefined, wd: number) => rows?.find((r) => r.weekday === wd);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const collect = (prefix: string) => days.flatMap((_, wd) => {
      const s = String(fd.get(`${prefix}s${wd}`) ?? ""), en = String(fd.get(`${prefix}e${wd}`) ?? "");
      return s && en ? [{ weekday: wd, startMin: toMin(s), endMin: en === "24:00" ? 1440 : toMin(en) }] : [];
    });
    setBusy(true); setMsg(null);
    try {
      await api(url, "PUT", wrap === "hours" ? { hours: collect("h") } : { hours: collect("h"), breaks: withBreaks ? collect("b") : [] });
      setMsg({ ok: true, text: labels.saved }); router.refresh();
    } catch (err) { setMsg({ ok: false, text: describeError(err, labels.error) }); } finally { setBusy(false); }
  }
  const time = (name: string, v?: number) => <input type="time" name={name} defaultValue={v !== undefined ? toHHMM(v === 1440 ? 1439 : v) : ""} className="h-10 rounded-lg border border-border bg-surface px-2" dir="ltr" />;
  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-xs text-muted">{labels.open} / {labels.close} — {labels.closed}: ∅</p>
      <div className="space-y-2">
        {days.map((d, wd) => (
          <div key={d} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="w-24 font-semibold">{d}</span>
            {time(`hs${wd}`, first(hours, wd)?.startMin)}–{time(`he${wd}`, first(hours, wd)?.endMin)}
            {withBreaks && <><span className="ms-3 text-muted">{labels.breaks}</span>{time(`bs${wd}`, first(breaks, wd)?.startMin)}–{time(`be${wd}`, first(breaks, wd)?.endMin)}</>}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" loading={busy}>{labels.save}</Button>
        {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-success" : "text-danger"}>{msg.text}</p>}
      </div>
    </form>
  );
}

export function UploadForm({ kind, label, uploadLabel, errorLabel, savedLabel, url }: { kind: "logo" | "cover" | "gallery"; label: string; uploadLabel: string; errorLabel: string; savedLabel: string; url: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set("kind", kind);
    setBusy(true); setMsg(null);
    try {
      const res = await fetch(url, { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(data.error ?? "INTERNAL", data.message);
      setMsg({ ok: true, text: savedLabel }); (e.target as HTMLFormElement).reset(); router.refresh();
    } catch (err) { setMsg({ ok: false, text: describeError(err, errorLabel) }); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-3">
      <label className="text-sm font-medium">{label} <input type="file" name="file" accept="image/jpeg,image/png,image/webp" required className="block text-sm" /></label>
      <Button type="submit" size="sm" loading={busy}>{uploadLabel}</Button>
      {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-success" : "text-danger"}>{msg.text}</p>}
    </form>
  );
}
