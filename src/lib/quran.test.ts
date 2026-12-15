import { describe, expect, it } from "vitest";
import { ayahOfDay, juzOf, juzOfPage, markText, position, progressOf, ramadan } from "./quran";

describe("quran", () => {
  it("knows where juz begin", () => {
    expect(juzOf(1, 1)).toBe(1); expect(juzOf(2, 141)).toBe(1); expect(juzOf(2, 142)).toBe(2);
    expect(juzOf(18, 74)).toBe(15); expect(juzOf(18, 75)).toBe(16); expect(juzOf(114, 6)).toBe(30);
  });
  it("positions and pages", () => {
    expect(position(1, 1)).toBe(0); expect(position(2, 1)).toBe(7);
    expect(juzOfPage(1)).toBe(1); expect(juzOfPage(22)).toBe(2); expect(juzOfPage(604)).toBe(30);
  });
  it("progress reads as a juz, never a decimal", () => {
    expect(progressOf({ mode: "ayah", surah: 2, ayah: 142, juz: 1, page: 1 }).juz).toBe(2);
    expect(progressOf({ mode: "juz", surah: 1, ayah: 1, juz: 3, page: 1 }).juz).toBe(3);
    expect(markText({ mode: "ayah", surah: 2, ayah: 142, juz: 1, page: 1 })).toBe("Al-Baqarah 142");
  });
  it("ayah of the day comes from the list and stays put for the day", () => {
    expect(ayahOfDay("2026-12-15")).toEqual(ayahOfDay("2026-12-15"));
  });
  it("finds the next Eid", () => {
    const r = ramadan("2026-12-15");
    expect(r.eid > "2027-03-01" && r.eid < "2027-03-15").toBe(true);
    expect(r.start < r.eid).toBe(true);
  });
});
