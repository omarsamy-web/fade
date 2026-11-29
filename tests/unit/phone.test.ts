import { describe, expect, it } from "vitest";
import { normalizeEgyptPhone } from "@/lib/phone";

describe("normalizeEgyptPhone", () => {
  it("normalizes valid formats", () => {
    expect(normalizeEgyptPhone("01012345678")).toBe("+201012345678");
    expect(normalizeEgyptPhone("+20 101 234 5678")).toBe("+201012345678");
    expect(normalizeEgyptPhone("٠١٢٢٣٤٥٦٧٨٩")).toBe("+201223456789");
    expect(normalizeEgyptPhone("201512345678")).toBe("+201512345678");
  });
  it("rejects invalid numbers", () => {
    for (const bad of ["", "0101234567", "01312345678", "+971501234567", "abc", "010123456789"])
      expect(normalizeEgyptPhone(bad)).toBeNull();
  });
});
