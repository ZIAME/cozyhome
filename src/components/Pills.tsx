"use client";
import { currentPrayer, nextPrayer, FIVE, type DayTimes } from "@/lib/prayer";
import { fmtMin } from "@/lib/dates";
import { isPrayed } from "@/lib/salah";
import type { SalahDay } from "@/lib/db";
import { mmss, type FocusView } from "@/hooks/useFocus";
import { CheckIcon, ClockIcon, MosqueIcon } from "./Icons";
import { useTopicOfDay } from "@/lib/topic";
import { DailyPillView, useDailyPills } from "./DailyPills";
import { MAX_PILLS, pickPills, useChosenPills } from "@/lib/pills";

type Props = {
  P: DayTimes; min: number; today: SalahDay | undefined; curDay: SalahDay | undefined; focus: FocusView;
  /** Today's prayers are excused (break days): the Deen pill shows today's research topic instead. */
  excused: boolean;
  /** Trackers in the room, for the "of the day" pills. */
  trackers: string[]; onOpen: (tracker: string, tab?: string) => void;
  onToggle: () => void; onGo: (to: "salah" | "library" | "focus") => void;
};

/**
 * The row of pills under the room: at most three, the trackers you chose in Settings (or the first ones in the room).
 * While a focus session runs, it takes the last place. The Deen pill grows a checkbox while a prayer's time is running.
 */
export function Pills({ P, min, today, curDay, focus, excused, trackers, onOpen, onToggle, onGo }: Props) {
  const chosen = useChosenPills();
  const daily = useDailyPills(trackers);
  if (chosen === undefined) return <nav className="pills" aria-label="Today at a glance" />;
  const focusing = focus.running || focus.paused;
  const ids = pickPills(chosen, trackers).slice(0, focusing ? MAX_PILLS - 1 : MAX_PILLS);
  return (
    <nav className="pills" aria-label="Today at a glance">
      {ids.map(id => id === "deen"
        ? (excused ? <TopicPill key={id} onGo={() => onGo("library")} /> : <PrayerPill key={id} P={P} min={min} today={today} curDay={curDay} onToggle={onToggle} onGo={() => onGo("salah")} />)
        : daily[id] ? <DailyPillView key={id} p={daily[id]!} onOpen={onOpen} /> : null)}
      {focusing && (
        <div className="pill focusing"><button className="pmain" onClick={() => onGo("focus")}>
          <span className="ic c2"><ClockIcon /></span><span className="t"><span className="n">{mmss(focus.left())}</span><span className="l">{focus.running ? focus.task || "focusing" : "paused"}</span></span>
        </button></div>
      )}
    </nav>
  );
}

function PrayerPill({ P, min, today, curDay, onToggle, onGo }: { P: DayTimes; min: number; today: SalahDay | undefined; curDay: SalahDay | undefined; onToggle: () => void; onGo: () => void }) {
  const cur = currentPrayer(P, min);
  const p = today?.p ?? {};
  const count = FIVE.filter(k => isPrayed(p[k])).length;
  const ticked = cur ? isPrayed(curDay?.p[cur.name]) : false;
  const next = nextPrayer(P, min);
  return (
    <div className={"pill" + (cur ? " split" : "")}>
      {cur && <>
        <button className={"pchk" + (ticked ? " on" : "")} role="checkbox" aria-checked={ticked} aria-label={`I prayed ${cur.name}`} onClick={onToggle}>
          <span className="box"><CheckIcon /></span>
          <span className="t"><span className="n">{cur.name}</span><span className="l">{ticked ? "prayed ✓" : `until ${fmtMin(cur.end)}`}</span></span>
        </button><span className="psep" />
      </>}
      <button className="pmain" onClick={onGo} aria-label={`${count} of 5 prayers today. ${cur ? "" : `Next: ${next.name} at ${fmtMin(next.at)}.`} Open Salah.`}>
        <span className="ic c1"><MosqueIcon /></span><span className="t"><span className="n">{count}/5</span><span className="l">{cur ? "prayers today" : `next: ${next.name} ${fmtMin(next.at)}`}</span></span>
        <span className="pdots">{FIVE.map(k => <i key={k} title={k} className={(isPrayed(p[k]) ? "y" : "") + (cur && !cur.dayOffset && cur.name === k ? " now" : "")} />)}</span>
      </button>
    </div>
  );
}

/** On break days, the prayer pill gives way to today's research topic from the Deen library. */
function TopicPill({ onGo }: { onGo: () => void }) {
  const [topic] = useTopicOfDay();
  return (
    <div className="pill ayah"><button className="pmain" onClick={onGo} aria-label={`Today’s research topic (${topic.cat}): ${topic.title}. Open the library.`}>
      <span className="ic c3"><BookIcon /></span>
      <span className="t"><span className="n">{topic.title}</span><span className="sh">Deen topic</span><span className="l">Today’s topic · {topic.cat}</span></span>
    </button></div>
  );
}
const BookIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z" /><path d="M12 6.5v13" /></svg>;
