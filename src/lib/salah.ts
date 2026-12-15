"use client";
import { db, type PrayerStatus, type SalahDay } from "./db";
import { SEED_DEMO } from "./config";
import { FIVE, type DayTimes } from "./prayer";
import { addDays, fromYmd, hash, todayStr, minutesNow } from "./dates";

export const isPrayed = (s?: PrayerStatus) => s === "ontime" || s === "late" || s === "qada";

/** What a day looks like before anything is saved (demo data only when SEED_DEMO is on). */
export function demoDay(ds: string, P: DayTimes): SalahDay {
  const empty: SalahDay = { date: ds, p: {}, x: {} };
  if (!SEED_DEMO) return empty;
  const t = todayStr();
  if (ds === t) {
    const m = minutesNow(), ends = { Fajr: P.Sunrise, Dhuhr: P.Asr, Asr: P.Maghrib } as const, p: SalahDay["p"] = {};
    for (const k of Object.keys(ends) as (keyof typeof ends)[]) if (m >= ends[k]) p[k] = "ontime";
    return { ...empty, p };
  }
  const age = (fromYmd(t).getTime() - fromYmd(ds).getTime()) / 864e5;
  if (age < 1 || age > 24) return empty;
  const h = hash(ds), p: SalahDay["p"] = {};
  FIVE.forEach((k, i) => { const r = (h >> (i * 5)) & 31; p[k] = r < 21 ? "ontime" : r < 26 ? "late" : r < 29 ? "qada" : "missed"; });
  if (age <= 9) FIVE.forEach(k => { if (p[k] === "missed") p[k] = "late"; });
  return { date: ds, p, x: { witr: (h & 3) !== 0, sunnah: (h & 4) !== 0, tahajjud: (h & 24) === 24 } };
}

export async function getDay(ds: string, P: DayTimes): Promise<SalahDay> {
  return (await db.salah.get(ds)) ?? demoDay(ds, P);
}

/** Tick a prayer as prayed on time, or untick it. */
export async function togglePrayed(ds: string, name: string, P: DayTimes) {
  const day = await getDay(ds, P);
  const p = { ...day.p };
  if (isPrayed(p[name])) delete p[name]; else p[name] = "ontime";
  await db.salah.put({ ...day, p });
}
export { addDays };

// ================= Prayed / Owed / Excused =================
/**
 * A break: days when prayers are excused (a period, or post-natal bleeding). It runs from `start` to `end` (open while
 * ongoing). On the start day, prayers before `from` are still owed; on the end day, prayers after `to` are owed.
 * Depending on the madhab, a prayer whose time had begun may still be owed, so both are adjustable.
 */
export type Break = { id?: string; start: string; end?: string; from?: string; to?: string };
/** "none" for `to`: nothing excused on the end day. */
export const NONE = "none";

export function excused(date: string, k: string, breaks: Break[], day?: SalahDay | null): boolean {
  if (day?.period) return true; // days marked with the old per-day switch
  const i = FIVE.indexOf(k as (typeof FIVE)[number]);
  return breaks.some(b => {
    if (date < b.start || (b.end && date > b.end)) return false;
    if (date === b.start && i < FIVE.indexOf((b.from ?? "Fajr") as (typeof FIVE)[number])) return false;
    if (b.end && date === b.end) { if (b.to === NONE) return false; if (i > FIVE.indexOf((b.to ?? "Isha") as (typeof FIVE)[number])) return false; }
    return true;
  });
}
export const breakOn = (date: string, breaks: Break[]) => breaks.find(b => date >= b.start && (!b.end || date <= b.end));

export type PState = "prayed" | "late" | "madeup" | "excused" | "upcoming" | "now" | "owed" | "blank";
/** When a prayer's time ends (minutes after midnight of its day). */
export const prayerEnd = (k: string, P: DayTimes) =>
  k === "Fajr" ? P.Sunrise : k === "Dhuhr" ? P.Asr : k === "Asr" ? P.Maghrib : k === "Maghrib" ? P.Isha : P.FajrTomorrow + 1440;

/**
 * Where a prayer stands. `now` is the moment (today's date and minutes; P are today's times).
 * A past prayer that wasn't logged is owed, from the day you started (`since`); before that it's blank.
 */
export function stateOf(date: string, k: string, day: SalahDay | null | undefined, breaks: Break[], now: { today: string; min: number; P: DayTimes }, since = ""): PState {
  const s = day?.p[k];
  if (s === "ontime") return "prayed";
  if (s === "late") return "late";
  if (s === "qada") return "madeup";
  if (excused(date, k, breaks, day)) return "excused";
  if (date > now.today) return "upcoming";
  if (date === now.today) {
    if (now.min < now.P[k as keyof DayTimes]) return "upcoming";
    if (now.min < prayerEnd(k, now.P)) return "now";
  }
  // last night's Isha runs until Fajr
  if (k === "Isha" && date === addDays(now.today, -1) && now.min < now.P.Fajr) return "now";
  if (s === "missed") return "owed";
  return !since || date >= since ? "owed" : "blank";
}
export const isDone = (st: PState) => st === "prayed" || st === "late" || st === "madeup";

/** Every owed prayer, oldest first. */
export function owedList(days: Map<string, SalahDay>, breaks: Break[], now: { today: string; min: number; P: DayTimes }, since: string) {
  const out: { date: string; k: string }[] = [];
  const legacy = [...days.values()].filter(d => d.date < since && FIVE.some(k => d.p[k] === "missed")).map(d => d.date);
  const start = [since || now.today, ...legacy].sort()[0];
  for (let d = start; d <= now.today; d = addDays(d, 1))
    for (const k of FIVE) if (stateOf(d, k, days.get(d), breaks, now, since) === "owed") out.push({ date: d, k });
  return out;
}

/** Day summaries for streaks: days with all five done (excused prayers count), and days fully excused (skipped). */
export function salahDays(days: Map<string, SalahDay>, breaks: Break[], now: { today: string; min: number; P: DayTimes }) {
  const full = new Set<string>(), rest = new Set<string>();
  const dates = new Set([...days.keys()]);
  for (const b of breaks) for (let d = b.start; d <= (b.end ?? now.today) && d <= now.today; d = addDays(d, 1)) dates.add(d);
  for (const d of dates) {
    const day = days.get(d);
    const ex = FIVE.filter(k => excused(d, k, breaks, day)).length;
    if (ex === 5) { rest.add(d); continue; }
    if (FIVE.every(k => excused(d, k, breaks, day) || isPrayed(day?.p[k]))) full.add(d);
  }
  return { full, rest };
}
