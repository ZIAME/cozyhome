import { describe, expect, it } from "vitest";
import { dueSlots, habitsNote, journalNote, morningNote, onBreak, readNotify, tzHours, waterNote, NOTIFY_DEFAULT, type Row } from "./notify-rules";
import { dayTimes, prayerTimes, LUCKNOW, DEFAULT_SETTINGS } from "./prayer";

const P = readNotify(null);
const room = ["deen", "planner", "journal", "habits", "fitness", "work"];
const times = dayTimes(new Date(2026, 0, 15), LUCKNOW, DEFAULT_SETTINGS);

describe("prefs", () => {
  it("defaults: everything on but water, all five prayers", () => {
    expect(P).toEqual(NOTIFY_DEFAULT);
  });
  it("cleans junk", () => {
    const p = readNotify({ off: ["journal", "nope"], prayers: ["Isha", "Fajr", "X"], morning: 9999, at: { journal: 1300.4, nope: 1 } });
    expect(p.off).toEqual(["journal"]); expect(p.prayers).toEqual(["Fajr", "Isha"]); expect(p.morning).toBe(1439); expect(p.at).toEqual({ journal: 1300 });
  });
});

describe("due slots", () => {
  it("a prayer is due from its time for half an hour", () => {
    expect(dueSlots(P, room, "2026-01-15", times.Asr, times).map(s => s.key)).toContain("2026-01-15:prayer:Asr");
    expect(dueSlots(P, room, "2026-01-15", times.Asr + 29, times).map(s => s.key)).toContain("2026-01-15:prayer:Asr");
    expect(dueSlots(P, room, "2026-01-15", times.Asr + 30, times).map(s => s.key)).not.toContain("2026-01-15:prayer:Asr");
    expect(dueSlots(P, room, "2026-01-15", times.Asr - 1, times).map(s => s.key)).not.toContain("2026-01-15:prayer:Asr");
  });
  it("only chosen prayers, none on break days, none without Deen", () => {
    const p = { ...P, prayers: ["Fajr" as const] };
    expect(dueSlots(p, room, "2026-01-15", times.Asr, times)).toEqual([]);
    expect(dueSlots(P, room, "2026-01-15", times.Asr, times, [{ start: "2026-01-14" }])).toEqual([]);
    expect(dueSlots(P, ["planner"], "2026-01-15", times.Asr, times)).toEqual([]);
  });
  it("one morning summary for all morning trackers; off when they're all off", () => {
    expect(dueSlots(P, room, "2026-01-15", 480, null).filter(s => s.kind === "morning")).toHaveLength(1);
    expect(dueSlots({ ...P, off: ["planner", "work"] }, room, "2026-01-15", 480, null).filter(s => s.kind === "morning")).toHaveLength(0);
  });
  it("timed notes follow their time", () => {
    expect(dueSlots({ ...P, at: { journal: 1200 } }, room, "2026-01-15", 1205, null).map(s => s.kind)).toContain("journal");
    expect(dueSlots(P, room, "2026-01-15", 1205, null).map(s => s.kind)).not.toContain("journal");
  });
  it("water only when switched on", () => {
    expect(dueSlots(P, room, "2026-01-15", 660, null).map(s => s.kind)).not.toContain("water");
    expect(dueSlots({ ...P, off: [] }, room, "2026-01-15", 660, null).map(s => s.key)).toContain("2026-01-15:water:660");
  });
});

describe("break days", () => {
  it("matches the Salah page's partial days", () => {
    const b = [{ start: "2026-01-10", from: "Asr", end: "2026-01-15", to: "Dhuhr" }];
    expect(onBreak("2026-01-10", "Dhuhr", b)).toBe(false);
    expect(onBreak("2026-01-10", "Asr", b)).toBe(true);
    expect(onBreak("2026-01-15", "Dhuhr", b)).toBe(true);
    expect(onBreak("2026-01-15", "Asr", b)).toBe(false);
    expect(onBreak("2026-01-15", "Fajr", [{ start: "2026-01-10", end: "2026-01-15", to: "none" }])).toBe(false);
  });
});

describe("notes", () => {
  const d = "2026-01-15";
  const rows: Row[] = [
    { tracker: "planner", kind: "task", date: d, f: { title: "Call mum", done: false } },
    { tracker: "planner", kind: "task", date: "2026-01-14", f: { title: "Late one", done: false } },
    { tracker: "planner", kind: "task", date: d, f: { title: "Done one", done: true } },
    { tracker: "work", kind: "task", f: { title: "Invoice", deadline: d, status: "To do" } },
    { tracker: "work", kind: "task", f: { title: "Later", deadline: "2026-02-01", status: "To do" } },
    { tracker: "habits", kind: "habit", f: { name: "Walk", days: [d] } },
    { tracker: "habits", kind: "habit", f: { name: "Read", days: [] } },
    { tracker: "fitness", kind: "water", date: d, f: { n: 4 } },
  ];
  it("morning summary lists what's due or late", () => {
    const n = morningNote(P, room, rows, d)!;
    expect(n.title).toBe("Today · 3 things"); expect(n.body).toBe("Call mum, Late one, Invoice");
    expect(morningNote({ ...P, off: ["planner"] }, room, rows, d)!.body).toBe("Invoice");
    expect(morningNote(P, room, [], d)).toBeNull();
  });
  it("journal only when nothing written today", () => {
    expect(journalNote([], d)).not.toBeNull();
    expect(journalNote([{ tracker: "journal", kind: "entry", date: d, f: {} }], d)).toBeNull();
  });
  it("habits left", () => {
    expect(habitsNote(rows, d)!.body).toBe("Read");
  });
  it("water when behind", () => {
    expect(waterNote(rows, d, 660)).toBeNull();
    expect(waterNote(rows, d, 840)!.body).toContain("4 of 8");
  });
});

describe("server time zones", () => {
  it("offset from the zone name", () => {
    expect(tzHours(new Date("2026-01-15T12:00:00Z"), "Asia/Kolkata")).toBe(5.5);
    expect(tzHours(new Date("2026-07-15T12:00:00Z"), "America/New_York")).toBe(-4);
  });
  it("prayer times with an explicit offset match the device's", () => {
    const local = prayerTimes(new Date(2026, 0, 15), LUCKNOW, DEFAULT_SETTINGS);
    const off = -new Date(2026, 0, 15).getTimezoneOffset() / 60;
    expect(prayerTimes(new Date("2026-01-15T12:00:00Z"), LUCKNOW, DEFAULT_SETTINGS, off)).toEqual(local);
  });
});
