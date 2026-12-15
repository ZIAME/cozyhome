import { describe, expect, it } from "vitest";
import { excused, owedList, salahDays, stateOf, type Break } from "./salah";
import type { DayTimes } from "./prayer";
import type { SalahDay } from "./db";

const P = { Fajr: 300, Sunrise: 380, Dhuhr: 740, Asr: 960, Maghrib: 1050, Isha: 1130, FajrTomorrow: 301 } as unknown as DayTimes;
const now = (min: number) => ({ today: "2026-12-15", min, P });

describe("salah states", () => {
  it("upcoming, now, owed through the day", () => {
    expect(stateOf("2026-12-15", "Dhuhr", null, [], now(600))).toBe("upcoming");
    expect(stateOf("2026-12-15", "Dhuhr", null, [], now(800))).toBe("now");
    expect(stateOf("2026-12-15", "Fajr", null, [], now(800))).toBe("owed");
    expect(stateOf("2026-12-14", "Isha", null, [], now(200))).toBe("now");
    expect(stateOf("2026-12-14", "Isha", null, [], now(320))).toBe("owed");
  });
  it("prayed, late, made up", () => {
    const d: SalahDay = { date: "2026-12-14", p: { Fajr: "ontime", Dhuhr: "late", Asr: "qada" }, x: {} };
    expect(["Fajr", "Dhuhr", "Asr"].map(k => stateOf(d.date, k, d, [], now(800)))).toEqual(["prayed", "late", "madeup"]);
  });
  it("nothing is owed before the day you started", () => {
    expect(stateOf("2026-12-01", "Fajr", null, [], now(800), "2026-12-10")).toBe("blank");
  });
});

describe("breaks", () => {
  const b: Break = { start: "2026-12-10", end: "2026-12-13", from: "Asr", to: "Dhuhr" };
  it("excuses from the chosen prayer on the start day to the chosen one on the end day", () => {
    expect(excused("2026-12-10", "Dhuhr", [b])).toBe(false);
    expect(excused("2026-12-10", "Asr", [b])).toBe(true);
    expect(excused("2026-12-11", "Fajr", [b])).toBe(true);
    expect(excused("2026-12-13", "Dhuhr", [b])).toBe(true);
    expect(excused("2026-12-13", "Asr", [b])).toBe(false);
    expect(excused("2026-12-14", "Fajr", [b])).toBe(false);
  });
  it("an open break runs to today", () => expect(excused("2026-12-15", "Isha", [{ start: "2026-12-14" }])).toBe(true));
  it("owed list skips excused prayers and counts the rest", () => {
    const days = new Map<string, SalahDay>();
    const owed = owedList(days, [b], now(1440 - 1), "2026-12-12");
    // 12th: all excused; 13th: Asr, Maghrib, Isha owed; 14th: five; 15th: Fajr..Maghrib (Isha still running)
    expect(owed.length).toBe(3 + 5 + 4);
  });
  it("fully excused days are rest days; mixed days count when the rest is prayed", () => {
    const days = new Map<string, SalahDay>([["2026-12-10", { date: "2026-12-10", p: { Fajr: "ontime", Dhuhr: "late" }, x: {} }]]);
    const { full, rest } = salahDays(days, [b], now(800));
    expect(full.has("2026-12-10")).toBe(true);
    expect(rest.has("2026-12-11") && rest.has("2026-12-12")).toBe(true);
    expect(full.has("2026-12-13")).toBe(false);
  });
});
