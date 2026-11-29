import { describe, expect, it } from "vitest";
import { addDays, cairoToUtcMs, utcToCairoDate, weekdayOf } from "@/lib/time";
import { computeBarberSlots, type SlotInput } from "@/server/services/availability";

describe("Cairo time", () => {
  it("handles winter (UTC+2) and summer (UTC+3) offsets", () => {
    expect(new Date(cairoToUtcMs("2030-01-07", 600)).toISOString()).toBe("2030-01-07T08:00:00.000Z");
    expect(new Date(cairoToUtcMs("2030-07-08", 600)).toISOString()).toBe("2030-07-08T07:00:00.000Z");
  });
  it("round-trips dates and computes weekday / addDays", () => {
    expect(utcToCairoDate(Date.parse("2030-01-07T22:30:00Z"))).toBe("2030-01-08"); // after local midnight
    expect(weekdayOf("2030-01-07")).toBe(1);
    expect(addDays("2030-02-28", 1)).toBe("2030-03-01");
  });
});

const base: SlotInput = {
  date: "2030-01-07", durationMin: 30, stepMin: 30, nowMs: Date.parse("2030-01-01T00:00:00Z"), minNoticeMin: 60, maxAdvanceDays: 30,
  hours: [{ startMin: 600, endMin: 720 }], breaks: [], daysOff: [], busy: [], isHoliday: false,
};
const hhmm = (ms: number) => new Date(ms + 2 * 3600_000).toISOString().slice(11, 16);

describe("computeBarberSlots", () => {
  it("generates slots that fit inside working hours", () => {
    expect(computeBarberSlots(base).map(hhmm)).toEqual(["10:00", "10:30", "11:00", "11:30"]);
    expect(computeBarberSlots({ ...base, durationMin: 60 }).map(hhmm)).toEqual(["10:00", "10:30", "11:00"]);
  });
  it("removes breaks, days off and existing bookings (including partial overlaps)", () => {
    const at = (m: number) => cairoToUtcMs("2030-01-07", m);
    expect(computeBarberSlots({ ...base, breaks: [{ startMin: 630, endMin: 660 }] }).map(hhmm)).toEqual(["10:00", "11:00", "11:30"]);
    expect(computeBarberSlots({ ...base, busy: [{ start: at(615), end: at(645) }] }).map(hhmm)).toEqual(["11:00", "11:30"]);
    expect(computeBarberSlots({ ...base, daysOff: [{ start: at(0), end: at(1440) }] })).toEqual([]);
  });
  it("returns nothing on holidays, past dates, beyond max advance", () => {
    expect(computeBarberSlots({ ...base, isHoliday: true })).toEqual([]);
    expect(computeBarberSlots({ ...base, nowMs: Date.parse("2030-01-09T00:00:00Z") })).toEqual([]);
    expect(computeBarberSlots({ ...base, maxAdvanceDays: 3 })).toEqual([]);
  });
  it("applies minimum notice", () => {
    const nowMs = Date.parse("2030-01-07T07:30:00Z"); // 09:30 local, notice 60 → earliest 10:30
    expect(computeBarberSlots({ ...base, nowMs }).map(hhmm)).toEqual(["10:30", "11:00", "11:30"]);
  });
});
