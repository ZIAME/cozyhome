/**
 * The idea jar: an always-there object in the room (like the gift box), not part of any tracker.
 * Ideas are records under their own tracker id ("ideajar"), so they sync and back up like everything else.
 */
import { useEffect, useMemo, useState } from "react";
import { db } from "./db";
import { addItem, str, useItems } from "./items";
import { ofTheDay, BORED_IDEAS } from "@/data/prompts";
import { todayStr } from "./dates";

export const JAR = "ideajar";

/** Ideas dropped in the jar before it had its own home (Hobbies → Idea jar) move into it, once. */
export async function moveOldIdeas() {
  const old = await db.items.where("[tracker+kind]").equals(["hobbies", "idea"]).toArray();
  if (!old.length) return;
  const now = Date.now();
  await db.items.bulkPut(old.map(it => ({ ...it, tracker: JAR, updated: now })));
}

export const useJarIdeas = () => useItems(JAR, "idea");
export const dropIdea = (text: string) => addItem(JAR, "idea", { text: text.trim() }, { date: todayStr() });

const KEY = "jar:today";
type Pick = { day: string; text: string };
const read = (): Pick | null => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } };

/**
 * Today's idea: from your ideas (or a starter one while the jar is empty), the same all day, until you ask for
 * another one. `another()` swaps it for a different idea and keeps that one for the rest of the day.
 */
export function useIdeaOfTheDay() {
  const ideas = useJarIdeas();
  const day = todayStr();
  const mine = useMemo(() => (ideas ?? []).map(i => str(i.f.text)).filter(Boolean), [ideas]);
  const pool = mine.length ? mine : BORED_IDEAS;
  const [picked, setPicked] = useState<Pick | null>(null);
  useEffect(() => { setPicked(read()); }, []);
  const chosen = picked?.day === day && pool.includes(picked.text) ? picked.text : ofTheDay(pool, "jar", day);
  const another = () => {
    const rest = pool.filter(t => t !== chosen);
    if (!rest.length) return;
    const p = { day, text: rest[Math.floor(Math.random() * rest.length)] };
    setPicked(p); try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* fine */ }
  };
  return { idea: chosen, fromJar: mine.length > 0, count: mine.length, canSwap: pool.length > 1, another, loaded: ideas !== undefined };
}
