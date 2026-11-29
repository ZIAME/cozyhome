"use client";
import { useMemo } from "react";
import { TRACKER } from "@/room/catalogue";
import { TrackerIcon } from "./Arrange";
import { num, str, useDayItem, useItems } from "@/lib/items";
import { useShared } from "@/lib/shared";
import { todayStr } from "@/lib/dates";
import { CODING_PROBLEMS, CONTENT_IDEAS, DESIGN_CHALLENGES, WRITING_PROMPTS, journalPromptFor, ofTheDay } from "@/data/prompts";
import { daysUntil } from "@/diary/kit";

/** At most this many "of the day" pills, so the row stays tidy. */
const MAX = 3;
const ORDER = ["journal", "code", "fitness", "writer", "content", "design", "mood", "gratitude", "habits", "study", "reading", "hobbies", "planner"];
type DailyPill = { tracker: string; tab?: string; title: string; label: string; before?: () => void };

/**
 * "Of the day" pills under the room: one per tracker that has something for today (a prompt, a problem, a count),
 * prompts first, only for trackers placed in the room (none from the drawer). Tapping one opens that tracker.
 */
export function DailyPills({ trackers, onOpen }: { trackers: string[]; onOpen: (tracker: string, tab?: string) => void }) {
  const t = todayStr();
  const water = useDayItem("fitness", "water", t);
  const habits = useItems("habits", "habit");
  const grat = useDayItem("gratitude", "day", t);
  const mood = useDayItem("mood", "checkin", t);
  const tasks = useItems("planner", "task");
  const exams = useItems("study", "exam");
  const topics = useItems("study", "topic");
  const books = useItems("reading", "book");
  const ideas = useItems("hobbies", "idea");
  const [, setPrompt] = useShared("j:prompt", "");

  const pills = useMemo(() => {
    const mine = new Set(trackers);
    const make: Record<string, () => DailyPill | null> = {
      journal: () => { const p = journalPromptFor(t, mine.has("deen")); return { tracker: "journal", tab: "write", title: p, label: "Journal prompt of the day", before: () => setPrompt(p) }; },
      code: () => ({ tracker: "code", tab: "learning", title: ofTheDay(CODING_PROBLEMS, "code", t), label: "Coding problem of the day" }),
      writer: () => ({ tracker: "writer", tab: "ideas", title: ofTheDay(WRITING_PROMPTS, "writer", t), label: "Writing prompt of the day" }),
      content: () => ({ tracker: "content", tab: "ideas", title: ofTheDay(CONTENT_IDEAS, "content", t), label: "Post idea of the day" }),
      design: () => ({ tracker: "design", tab: "notebook", title: ofTheDay(DESIGN_CHALLENGES, "design", t), label: "Design challenge of the day" }),
      fitness: () => ({ tracker: "fitness", tab: "today", title: `${num(water?.f.n)} of 8 glasses`, label: "Water today" }),
      mood: () => (mood?.f.mood ? null : { tracker: "mood", tab: "checkin", title: "How are you today?", label: "Mood check-in" }),
      gratitude: () => {
        const n = Array.isArray(grat?.f.things) ? (grat!.f.things as string[]).filter(Boolean).length : 0;
        return { tracker: "gratitude", tab: "today", title: `${n} of 3 good things`, label: "Gratitude today" };
      },
      habits: () => {
        if (!habits?.length) return null;
        const done = habits.filter(h => Array.isArray(h.f.days) && (h.f.days as string[]).includes(t)).length;
        return { tracker: "habits", tab: "today", title: `${done} of ${habits.length} habits`, label: "Done today" };
      },
      planner: () => {
        const left = (tasks ?? []).filter(x => !x.f.done && (x.date ?? t) <= t).length;
        return { tracker: "planner", tab: "today", title: left ? `${left} task${left === 1 ? "" : "s"} left` : "No tasks left", label: "Planner today" };
      },
      study: () => {
        const next = (exams ?? []).filter(e => str(e.f.date) >= t).sort((a, b) => str(a.f.date).localeCompare(str(b.f.date)))[0];
        if (next) { const d = daysUntil(str(next.f.date)); return { tracker: "study", tab: "exams", title: `${str(next.f.subject)} in ${d} day${d === 1 ? "" : "s"}`, label: "Next exam" }; }
        const due = (topics ?? []).filter(x => str(x.f.next || t) <= t).length;
        return due ? { tracker: "study", tab: "revision", title: `${due} to revise`, label: "Revision today" } : null;
      },
      reading: () => {
        const b = (books ?? []).find(x => x.f.status === "Reading now");
        return b ? { tracker: "reading", tab: "shelf", title: str(b.f.title), label: num(b.f.page) ? `Reading · page ${num(b.f.page)}` : "Reading now" } : null;
      },
      hobbies: () => (ideas?.length ? { tracker: "hobbies", tab: "ideas", title: str(ofTheDay(ideas, "hobby", t).f.text), label: "From your idea jar" } : null),
    };
    // prompts first (journal, coding problem, water…), then counts; only for trackers in the room
    return ORDER.filter(id => mine.has(id)).map(id => make[id]?.()).filter((p): p is DailyPill => !!p).slice(0, MAX);
  }, [trackers, t, water, habits, grat, mood, tasks, exams, topics, books, ideas, setPrompt]);

  return <>{pills.map(p => {
    const tr = TRACKER[p.tracker];
    return (
      <div key={p.tracker} className="pill daily"><button className="pmain" onClick={() => { p.before?.(); onOpen(p.tracker, p.tab); }} aria-label={`${p.label}: ${p.title}. Open ${tr.title}.`}>
        <span className="ic" style={{ background: tr.colour, color: tr.deep }}><TrackerIcon t={tr} /></span>
        <span className="t"><span className="n">{p.title}</span><span className="l">{p.label}</span></span>
      </button></div>
    );
  })}</>;
}
