/**
 * Which notifications a person wants, and when each one is due. Shared word for word by the app (the Settings
 * screen) and the Supabase function `notify` (scripts/build-push-function.mjs copies this file, with prayer.ts and
 * daily-topic.ts, into supabase/functions/notify/index.ts). No runtime imports on purpose: type imports only.
 */
import type { DayTimes, PrayerName } from "./prayer";

/** One kind of notification, shown as one switch in Settings. `tracker` null = always available. */
export type NoteKind = "prayers" | "topic" | "planner" | "work" | "design" | "study" | "content" | "journal" | "habits" | "water" | "focus";
export type NoteDef = { id: NoteKind; tracker: string | null; label: string; hint: string; when: "prayers" | "time" | "morning" | "none"; at?: number };

export const NOTES: NoteDef[] = [
  { id: "prayers", tracker: "deen", label: "Prayer times", hint: "As each prayer begins", when: "prayers" },
  { id: "topic", tracker: "deen", label: "Today’s topic", hint: "Something to learn about", when: "time", at: 480 },
  { id: "planner", tracker: "planner", label: "Today’s tasks", hint: "And any left from before", when: "morning" },
  { id: "work", tracker: "work", label: "Deadlines", hint: "Due today or late", when: "morning" },
  { id: "design", tracker: "design", label: "Deadlines", hint: "Due today or late", when: "morning" },
  { id: "study", tracker: "study", label: "Due today", hint: "Assignments, exams and revision", when: "morning" },
  { id: "content", tracker: "content", label: "Posts for today", hint: "Planned to go out today", when: "morning" },
  { id: "journal", tracker: "journal", label: "Evening nudge", hint: "Only if you haven’t written", when: "time", at: 1260 },
  { id: "habits", tracker: "habits", label: "Habit check-in", hint: "Only if some are left", when: "time", at: 1200 },
  { id: "water", tracker: "fitness", label: "Water", hint: "At 11, 2 and 5 if you’re behind", when: "none" },
  { id: "focus", tracker: null, label: "Focus timer done", hint: "When a session ends", when: "none" },
];
export const MORNING_KINDS: NoteKind[] = ["planner", "work", "design", "study", "content"];
const FIVE_P: PrayerName[] = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];

/** Saved in the synced settings table, key "notify". One set for the account; each device opts in on its own. */
export type NotifyPrefs = { v: 1; off: NoteKind[]; prayers: PrayerName[]; at: Partial<Record<NoteKind, number>>; morning: number };
export const NOTIFY_DEFAULT: NotifyPrefs = { v: 1, off: ["water"], prayers: [...FIVE_P], at: {}, morning: 480 };

const minute = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(1439, Math.round(v))) : d);
export function readNotify(raw: unknown): NotifyPrefs {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<NotifyPrefs>;
  const ids = NOTES.map(n => n.id);
  const at: NotifyPrefs["at"] = {};
  for (const n of NOTES) if (n.when === "time" && r.at && typeof r.at[n.id] === "number") at[n.id] = minute(r.at[n.id], n.at ?? 480);
  return {
    v: 1,
    off: Array.isArray(r.off) ? r.off.filter((x): x is NoteKind => ids.includes(x as NoteKind)) : [...NOTIFY_DEFAULT.off],
    prayers: Array.isArray(r.prayers) ? FIVE_P.filter(p => r.prayers!.includes(p)) : [...FIVE_P],
    at, morning: minute(r.morning, 480),
  };
}
export const isOn = (p: NotifyPrefs, k: NoteKind) => !p.off.includes(k) && (k !== "prayers" || p.prayers.length > 0);
export const timeOf = (p: NotifyPrefs, k: NoteKind) => { const n = NOTES.find(x => x.id === k)!; return n.when === "morning" ? p.morning : p.at[k] ?? n.at ?? 480; };
/** The notes that apply to a room: those of the trackers in it, plus the always-on ones. */
export const notesFor = (room: string[]) => NOTES.filter(n => !n.tracker || room.includes(n.tracker));

/** The water reminders: at these minutes, nudge if fewer glasses than this. */
export const WATER_SLOTS: [number, number][] = [[660, 3], [840, 5], [1020, 6]];
/** How long after its time a notification may still go out (the server can miss a run). */
export const LATE_OK = 30;

/** A notification that is due now. `key` is unique per person and day, so each one is sent once. */
export type Slot = { key: string; kind: NoteKind | "morning"; prayer?: PrayerName; at: number };
export type BreakRow = { start: string; end?: string; from?: string; to?: string };

/** Is this prayer on a break day (the same rule as the Salah page)? */
export function onBreak(date: string, prayer: PrayerName, breaks: BreakRow[]): boolean {
  const i = FIVE_P.indexOf(prayer);
  return breaks.some(b => {
    if (!b.start || date < b.start || (b.end && date > b.end)) return false;
    if (date === b.start && i < FIVE_P.indexOf((b.from ?? "Fajr") as PrayerName)) return false;
    if (b.end && date === b.end) { if (b.to === "none") return false; if (i > FIVE_P.indexOf((b.to ?? "Isha") as PrayerName)) return false; }
    return true;
  });
}

/**
 * What is due at `minute` of `date` (local). Morning kinds come back as one "morning" slot.
 * `times` is null when Deen isn't set up (no prayer notifications then).
 */
export function dueSlots(p: NotifyPrefs, room: string[], date: string, minute: number, times: DayTimes | null, breaks: BreakRow[] = []): Slot[] {
  const out: Slot[] = [];
  const near = (at: number) => minute >= at && minute < at + LATE_OK;
  const has = (k: NoteKind) => isOn(p, k) && notesFor(room).some(n => n.id === k);
  if (has("prayers") && times) for (const pr of p.prayers) {
    if (near(times[pr]) && !onBreak(date, pr, breaks)) out.push({ key: `${date}:prayer:${pr}`, kind: "prayers", prayer: pr, at: times[pr] });
  }
  for (const k of ["topic", "journal", "habits"] as NoteKind[]) if (has(k) && near(timeOf(p, k))) out.push({ key: `${date}:${k}`, kind: k, at: timeOf(p, k) });
  if (MORNING_KINDS.some(has) && near(p.morning)) out.push({ key: `${date}:morning`, kind: "morning", at: p.morning });
  if (has("water")) for (const [at] of WATER_SLOTS) if (near(at)) out.push({ key: `${date}:water:${at}`, kind: "water", at });
  return out;
}

/** A record as the server sees it (the items table). */
export type Row = { tracker: string; kind: string; date?: string | null; f: Record<string, unknown>; deleted?: boolean };
export type Note = { title: string; body: string; url: string; tag: string };
const s = (v: unknown) => (typeof v === "string" ? v : "");
const list = (xs: string[], max = 3) => xs.slice(0, max).join(", ") + (xs.length > max ? ` and ${xs.length - max} more` : "");
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export const prayerNote = (pr: PrayerName, at: string): Note =>
  ({ title: `${pr} · ${at}`, body: `It’s time for ${pr}.`, url: "/?open=deen/salah", tag: `prayer-${pr}` });

/** The morning summary: what is due today (or late) in each switched-on tracker. Null when the day is clear. */
export function morningNote(p: NotifyPrefs, room: string[], rows: Row[], date: string): Note | null {
  const on = (k: NoteKind) => isOn(p, k) && room.includes(k);
  const live = rows.filter(r => !r.deleted);
  const titles: string[] = [];
  let first = "";
  const add = (k: NoteKind, xs: string[]) => { xs = xs.filter(Boolean); if (!xs.length) return; titles.push(...xs); first = first || k; };
  if (on("planner")) add("planner", live.filter(r => r.tracker === "planner" && r.kind === "task" && !r.f.done && s(r.date) && s(r.date) <= date).map(r => s(r.f.title)));
  for (const k of ["work", "design"] as NoteKind[]) if (on(k)) add(k, live.filter(r => r.tracker === k && r.kind === "task" && r.f.status !== "Done" && s(r.f.deadline) && s(r.f.deadline) <= date).map(r => s(r.f.title)));
  if (on("study")) add("study", live.filter(r => r.tracker === "study" && (
    (r.kind === "assignment" && r.f.status !== "Done" && s(r.f.deadline) && s(r.f.deadline) <= date) ||
    (r.kind === "exam" && s(r.f.date) === date) || (r.kind === "topic" && s(r.f.next) && s(r.f.next) <= date))
  ).map(r => r.kind === "topic" ? `Revise ${s(r.f.topic)}` : r.kind === "exam" ? `${s(r.f.subject) || s(r.f.title)} exam` : s(r.f.title)));
  if (on("content")) add("content", live.filter(r => r.tracker === "content" && r.kind === "post" && r.f.status !== "Posted" && s(r.f.date) === date).map(r => s(r.f.title)));
  if (!titles.length) return null;
  const open = { planner: "planner/today", work: "work/board", design: "design/board", study: "study/assignments", content: "content/pipeline" }[first] ?? "planner/today";
  return { title: `Today · ${plural(titles.length, "thing")}`, body: list(titles), url: `/?open=${open}`, tag: "morning" };
}

export function journalNote(rows: Row[], date: string): Note | null {
  if (rows.some(r => !r.deleted && r.tracker === "journal" && r.kind === "entry" && r.date === date)) return null;
  return { title: "Your journal", body: "A few lines about today?", url: "/?open=journal/write", tag: "journal" };
}

export function habitsNote(rows: Row[], date: string): Note | null {
  const habits = rows.filter(r => !r.deleted && r.tracker === "habits" && r.kind === "habit");
  const left = habits.filter(h => !(Array.isArray(h.f.days) && (h.f.days as string[]).includes(date))).map(h => s(h.f.name)).filter(Boolean);
  if (!left.length) return null;
  return { title: `${plural(left.length, "habit")} left today`, body: list(left), url: "/?open=habits/today", tag: "habits" };
}

export function waterNote(rows: Row[], date: string, at: number, goal = 8): Note | null {
  const want = WATER_SLOTS.find(w => w[0] === at)?.[1] ?? goal;
  const n = Number(rows.find(r => !r.deleted && r.tracker === "fitness" && r.kind === "water" && r.date === date)?.f.n) || 0;
  if (n >= want) return null;
  return { title: "Water", body: n ? `${n} of ${goal} glasses so far. Time for another?` : "Time for a glass of water.", url: "/?open=fitness/today", tag: "water" };
}

export const focusNote = (task: string): Note =>
  ({ title: "Focus session done", body: task ? `Nice work on ${task}. Take a short break.` : "Nice work. Take a short break.", url: "/", tag: "focus" });

/** The offset of a time zone from UTC at a moment, in hours (for prayer times on the server). */
export function tzHours(now: Date, tz: string): number {
  const f = (zone: string) => {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(now);
    const g = (t: string) => Number(parts.find(x => x.type === t)?.value ?? 0);
    return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"));
  };
  try { return (f(tz) - f("UTC")) / 3600000; } catch { return 0; }
}
