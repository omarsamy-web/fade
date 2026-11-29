/** Time helpers for the Egyptian market. Instants are UTC; business rules are evaluated in Africa/Cairo (has DST). */
export const TZ = "Africa/Cairo";
const dtf = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });

function offsetMs(utcMs: number): number {
  const p = Object.fromEntries(dtf.formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

export type DateStr = string; // YYYY-MM-DD (Cairo calendar date)
export const isDateStr = (s: string): s is DateStr => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));

/** UTC epoch ms of `minutes` after local midnight on Cairo calendar date `date` (minutes may be 1440 → next midnight). */
export function cairoToUtcMs(date: DateStr, minutes: number): number {
  const [y, m, d] = date.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, minutes);
  const first = guess - offsetMs(guess);
  return guess - offsetMs(first);
}

export function utcToCairoDate(ms: number): DateStr {
  const p = Object.fromEntries(dtf.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

/** Weekday 0=Sunday..6=Saturday of a calendar date. */
export const weekdayOf = (date: DateStr): number => new Date(date + "T00:00:00Z").getUTCDay();

export function addDays(date: DateStr, n: number): DateStr {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
