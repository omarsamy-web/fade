import { describe, expect, it } from "vitest";
import { haversineKm } from "@/lib/geo";

describe("haversineKm", () => {
  it("is ~0 for same point and ~120km Cairo→Alexandria", () => {
    expect(haversineKm({ lat: 30, lng: 31 }, { lat: 30, lng: 31 })).toBeCloseTo(0, 5);
    const d = haversineKm({ lat: 30.0444, lng: 31.2357 }, { lat: 31.2001, lng: 29.9187 });
    expect(d).toBeGreaterThan(170);
    expect(d).toBeLessThan(185);
  });
});
