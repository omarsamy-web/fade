import { describe, expect, it } from "vitest";
import { formatEGP } from "@/lib/format";

describe("formatEGP", () => {
  it("formats in English", () => expect(formatEGP(150, "en")).toMatch(/EGP|E£/));
  it("formats in Arabic with Arabic digits", () => expect(formatEGP(150, "ar")).toMatch(/١٥٠/));
});
