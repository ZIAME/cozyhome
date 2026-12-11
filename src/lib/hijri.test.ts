import { describe, expect, it } from "vitest";
import { hijriText, tabularHijri } from "./hijri";

describe("hijri", () => {
  it("tabular calendar lands on known dates (within a day)", () => {
    const t = tabularHijri(new Date(2025, 2, 1)); // 1 Ramadan 1446 (Umm al-Qura)
    expect([t.y, t.m]).toEqual([1446, 9]);
    expect(Math.abs(t.d - 1)).toBeLessThanOrEqual(1);
    const u = tabularHijri(new Date(2026, 11, 11)); // ~1 Rajab 1448
    expect([u.y, u.m === 7 || u.m === 6]).toEqual([1448, true]);
  });
  it("reads as day month year AH, with no Gregorian month names", () => {
    const s = hijriText(new Date(2026, 11, 11));
    expect(s).toMatch(/^\d{1,2} [A-Z][\w' -]+ 1448 AH$/);
    expect(s).not.toMatch(/July|BC|December/);
  });
});
