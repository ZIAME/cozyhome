"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { db, setSetting } from "./db";

/** At most this many pills under the room, on every screen size. */
export const MAX_PILLS = 3;
/** Trackers that have a pill: Deen (today's prayers), then the "of the day" ones. */
export const PILL_ORDER = ["deen", "journal", "code", "fitness", "writer", "content", "design", "mood", "gratitude", "habits", "study", "reading", "hobbies", "planner"];
export const PILL_NAMES: Record<string, string> = {
  deen: "Today’s prayers", journal: "Journal prompt", code: "Coding problem", fitness: "Water today", writer: "Writing prompt", content: "Post idea",
  design: "Design challenge", mood: "Mood check-in", gratitude: "Three good things", habits: "Habits done", study: "Next exam or revision",
  reading: "Book you’re reading", hobbies: "From your idea jar", planner: "Tasks left today",
};
const KEY = "home:pills";

/** The pills to show: the ones you chose (still in the room), else the first few in the room. */
export function pickPills(chosen: string[] | null | undefined, inRoom: string[]) {
  const room = new Set(inRoom);
  const mine = (chosen ?? []).filter(id => room.has(id) && PILL_ORDER.includes(id)).slice(0, MAX_PILLS);
  if (chosen && mine.length) return mine;
  if (chosen && chosen.length === 0) return [];
  return PILL_ORDER.filter(id => room.has(id)).slice(0, MAX_PILLS);
}
/** undefined while loading, null when never chosen. */
export const useChosenPills = () => useLiveQuery(async () => ((await db.settings.get(KEY))?.value as string[] | undefined) ?? null, []);
export const setChosenPills = (ids: string[]) => setSetting(KEY, ids.slice(0, MAX_PILLS));
