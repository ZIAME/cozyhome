"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Item } from "@/lib/db";
import { addItem, num, setDayItem, str, updateItem, useDayItem, useItems } from "@/lib/items";
import { addDays, fromYmd, todayStr } from "@/lib/dates";
import { useShared } from "@/lib/shared";
import { preparePhoto } from "@/lib/photo";
import { useLayout } from "@/room/useLayout";
import { JOURNAL_PROMPTS as PROMPTS, ofTheDay } from "@/data/prompts";
import { EntrySheet, JournalSheet, Pager, turnPage } from "./journal";
import { useShowSide, DayNav, Empty, Jar, MonthGrid, PageHead, Section, Tag, monthStart, prettyDay, streaks, useDay } from "./kit";
import { useHideStreaks } from "./privacy";

// ---------- mood scale (shared by Journal and Mood) ----------
export const MOODS = [
  { v: 1, label: "Rough", c: "#A894B0" }, { v: 2, label: "Low", c: "#E8A091" }, { v: 3, label: "Okay", c: "#F2D27A" },
  { v: 4, label: "Good", c: "#E9A23B" }, { v: 5, label: "Great", c: "#D2692A" },
];
export const moodColour = (v: unknown) => MOODS.find(m => m.v === v)?.c ?? null;
export function MoodScale({ value, onChange }: { value?: number; onChange: (v: number) => void }) {
  return (
    <div className="m-scale" role="radiogroup" aria-label="Mood">
      {MOODS.map(m => (
        <button key={m.v} role="radio" aria-checked={value === m.v} className={"m-pick" + (value === m.v ? " on" : "")} style={{ ["--mc" as string]: m.c }} onClick={() => onChange(m.v)}>
          <i aria-hidden="true" />{m.label}
        </button>
      ))}
    </div>
  );
}

/** Shows a stored photo (a Blob) and frees it afterwards. */
export function Photo({ blob, alt, id }: { blob?: Blob; alt: string; id?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<"ok" | "fixing" | "bad">("ok");
  const tried = useRef(false); // one repair per photo, so a copy that still won't draw can't loop
  useEffect(() => { setState("ok"); if (!blob) { setUrl(null); return; } const u = URL.createObjectURL(blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [blob]);
  // A photo saved before photos were checked can be in a format this browser can't draw (like HEIC from
  // an Android camera). Convert it once; with its id, the fixed copy is saved (and synced) in its place.
  const repair = async () => {
    if (!blob || state !== "ok") return;
    if (tried.current) { setState("bad"); return; }
    tried.current = true; setState("fixing");
    try {
      const fixed = (await preparePhoto(blob)).blob;
      if (id) await updateItem(id, {}, { blob: fixed });
      else setUrl(URL.createObjectURL(fixed));
      setState("ok");
    } catch { setState("bad"); }
  };
  if (state === "bad") return <span className="k-photo k-photo-bad" role="img" aria-label={alt}>This photo can&rsquo;t be shown here. Remove it and add it again.</span>;
  if (state === "fixing") return <span className="k-photo k-photo-bad" role="img" aria-label={alt}>Opening photo…</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img className="k-photo" src={url} alt={alt} onError={repair} /> : null;
}

// ================= Journal =================
/** The prompt on today's page: one you rolled, or else one picked for the day from the chosen kind. */
export function useJournalPrompt(): [string, (p: string) => void] {
  const [cat] = useShared("j:cat", "Random & fun");
  const [prompt, setPrompt] = useShared("j:prompt", "");
  const list = PROMPTS[cat] ?? PROMPTS["Random & fun"];
  return [prompt || ofTheDay(list, `journal:${cat}`, todayStr()), setPrompt];
}
export function JournalWriteLeft() {
  const [cat, setCat] = useShared("j:cat", "Random & fun");
  const { layout } = useLayout();
  const cats = Object.keys(PROMPTS).filter(c => c !== "Deen" || layout.picked.includes("deen"));
  const [prompt, setPrompt] = useJournalPrompt();
  const roll = () => { const a = (PROMPTS[cat] ?? []).filter(p => p !== prompt); setPrompt(a[Math.floor(Math.random() * a.length)]); };
  const [day] = useDay("journal");
  const entry = useDayItem("journal", "entry", day);
  const showSide = useShowSide();
  const onPage = !!entry && str(entry.f.prompt) === prompt;
  /** Only when you ask: put the prompt at the top of the day's page. */
  const use = async () => {
    if (entry) await updateItem(entry.id, { prompt }); else await addItem("journal", "entry", { prompt }, { date: day });
    showSide("right");
  };
  return (
    <>
      <PageHead eyebrow="Journal · Write" title="Need a nudge?" />
      <div className="k-chips">{cats.map(c => <button key={c} className={"k-chip" + (c === cat ? " on" : "")} onClick={() => { setCat(c); setPrompt(""); }}>{c}</button>)}</div>
      <div className="k-jar"><div className="k-jar-glass"><b className="lib-t">{prompt}</b></div>
        <div className="k-actions"><button className="k-btn" onClick={roll}>Another prompt</button>
          <button className="k-link" onClick={use} disabled={onPage}>{onPage ? "On your page ✓" : "Write about this →"}</button></div></div>
    </>
  );
}

export function JournalWriteRight() {
  const [day, setDay] = useDay("journal");
  return <><DayNav day={day} setDay={setDay} /><JournalSheet day={day} /></>;
}

function EntryView({ it, empty, page, setPages }: { it: Item | null | undefined; empty: string; page: number; setPages: (n: number) => void }) {
  if (it === undefined) return null;
  if (!it) return <Empty>{empty}</Empty>;
  const m = MOODS.find(x => x.v === it.f.mood);
  return (
    <article className="j-view">
      <div className="j-view-h"><b>{prettyDay(it.date)}</b>{m && <Tag><i className="dot" style={{ background: m.c }} />{m.label}</Tag>}</div>
      <EntrySheet it={it} page={page} setPages={setPages} />
      {Array.isArray(it.f.tags) && it.f.tags.length > 0 && <div className="k-chips">{(it.f.tags as string[]).map(t => <Tag key={t} tone="soft">#{t}</Tag>)}</div>}
    </article>
  );
}
const yearAgo = (d: string) => `${Number(d.slice(0, 4)) - 1}${d.slice(4)}`;
export function JournalCalLeft() {
  const [day, setDay] = useDay("journal");
  const [month, setMonth] = useShared("j:month", monthStart(todayStr()));
  const showSide = useShowSide();
  const all = useItems("journal", "entry");
  const hidden = useHideStreaks();
  const by = useMemo(() => new Map((all ?? []).map(e => [e.date!, e])), [all]);
  const { cur } = streaks(new Set(by.keys()));
  const ago = by.get(yearAgo(todayStr()));
  return (
    <>
      <PageHead eyebrow="Journal · Calendar" title="Your days" />
      <MonthGrid month={month} setMonth={setMonth} selected={day} onPick={d => { setDay(d); showSide("right"); }} paint={d => (by.has(d) ? moodColour(by.get(d)!.f.mood) ?? "#EBD3B0" : null)} />
      <div className="k-legend">{MOODS.map(m => <span key={m.v}><i style={{ background: m.c }} />{m.label}</span>)}</div>
      {!hidden && cur > 0 && <p className="k-note">{cur}-day writing streak</p>}
      {ago && (
        <button className="j-ago" onClick={() => { setDay(ago.date!); setMonth(monthStart(ago.date!)); showSide("right"); }}>
          <span className="washi" aria-hidden="true" />
          <small>A year ago today</small>
          <span className="ink">{str(ago.f.text).split("\n")[0].slice(0, 90) || "You wrote something. Read it →"}</span>
        </button>
      )}
    </>
  );
}
/** Read like a diary: turn the pages of an entry, and past its last page into the next entry. */
export function JournalCalRight() {
  const [day, setDay] = useDay("journal");
  const [, setMonth] = useShared("j:month", monthStart(todayStr()));
  const it = useDayItem("journal", "entry", day);
  const all = useItems("journal", "entry");
  const dates = useMemo(() => [...new Set((all ?? []).map(e => e.date!))].sort(), [all]);
  const [page, setPage] = useState(0), [pages, setPagesRaw] = useState(1);
  const toLast = useRef(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!toLast.current) setPage(0); }, [day]);
  const setPages = useCallback((n: number) => { setPagesRaw(n); if (toLast.current) { toLast.current = false; setPage(n - 1); } }, []);
  const earlier = [...dates].reverse().find(d => d < day), later = dates.find(d => d > day);
  const turn = (dir: 1 | -1) => turnPage(box.current, dir);
  const go = (d: string) => { setDay(d); setMonth(monthStart(d)); };
  const prev = () => { turn(-1); if (page > 0) setPage(page - 1); else if (earlier) { toLast.current = true; go(earlier); } };
  const next = () => { turn(1); if (page < pages - 1) setPage(page + 1); else if (later) go(later); };
  const n = dates.indexOf(day);
  return (
    <>
      <div className="j-read" ref={box}>
        <EntryView it={it} empty={`Nothing written on ${prettyDay(day)}.`} page={page} setPages={setPages} />
      </div>
      {(dates.length > 0) && (
        <Pager canPrev={page > 0 || !!earlier} canNext={(!!it && page < pages - 1) || !!later} prev={prev} next={next}
          prevLabel={page > 0 ? "Previous page" : "Earlier entry"} nextLabel={it && page < pages - 1 ? "Next page" : "Later entry"}
          label={it ? <>{pages > 1 ? `Page ${page + 1} of ${pages}` : "1 page"}<small>{n >= 0 ? ` · entry ${n + 1} of ${dates.length}` : ""}</small></> : "Turn to an entry"} />
      )}
    </>
  );
}

// ================= Mood =================
export function MoodCheckLeft() {
  const [day, setDay] = useDay("mood");
  const it = useDayItem("mood", "checkin", day);
  const [note, setNote] = useState("");
  useEffect(() => { setNote(it ? str(it.f.note) : ""); }, [it]);
  return (
    <>
      <PageHead eyebrow="Mood · Check in" title="How are you?" />
      <DayNav day={day} setDay={setDay} />
      <MoodScale value={it ? num(it.f.mood) : undefined} onChange={v => setDayItem("mood", "checkin", day, { mood: v })} />
      <label className="k-field wide"><span>A line about why</span>
        <textarea className="k-in" rows={3} value={note} onChange={e => setNote(e.target.value)} onBlur={() => it || note ? setDayItem("mood", "checkin", day, { note }) : null} placeholder="Slept well, finished the logo…" /></label>
    </>
  );
}
export function MoodCheckRight() {
  const all = useItems("mood", "checkin");
  const by = useMemo(() => new Map((all ?? []).map(e => [e.date!, e])), [all]);
  const t = todayStr();
  const week = Array.from({ length: 14 }, (_, i) => addDays(t, i - 13));
  return (
    <Section title="Last two weeks">
      <div className="m-strip">{week.map(d => { const m = MOODS.find(x => x.v === by.get(d)?.f.mood); return <div key={d} title={`${prettyDay(d)}${m ? ": " + m.label : ""}`}><i style={{ height: m ? `${m.v * 20}%` : "6%", background: m?.c ?? "#EBD3B0" }} /><small>{fromYmd(d).toLocaleDateString("en-GB", { weekday: "narrow" })}</small></div>; })}</div>
      <ul className="k-rows">{(all ?? []).slice(0, 6).filter(e => e.f.note).map(e => <li key={e.id} className="k-row"><div className="k-row-main"><div className="k-row-t">{MOODS.find(m => m.v === e.f.mood)?.label ?? "—"}</div><div className="k-row-m">{prettyDay(e.date)}</div><p className="k-text">{str(e.f.note)}</p></div></li>)}</ul>
    </Section>
  );
}
export function MoodMonthLeft() {
  const [day, setDay] = useDay("mood");
  const [month, setMonth] = useShared("mood:month", monthStart(todayStr()));
  const showSide = useShowSide();
  const all = useItems("mood", "checkin");
  const by = useMemo(() => new Map((all ?? []).map(e => [e.date!, e])), [all]);
  return <><PageHead eyebrow="Mood · Month" title="The month in colour" /><MonthGrid month={month} setMonth={setMonth} selected={day} onPick={d => { setDay(d); showSide("right"); }} paint={d => moodColour(by.get(d)?.f.mood)} />
    <div className="k-legend">{MOODS.map(m => <span key={m.v}><i style={{ background: m.c }} />{m.label}</span>)}</div></>;
}
export function MoodMonthRight() {
  const [day] = useDay("mood");
  const it = useDayItem("mood", "checkin", day);
  const m = MOODS.find(x => x.v === it?.f.mood);
  return <Section title={prettyDay(day)}>{it ? <><Tag><i className="dot" style={{ background: m?.c }} />{m?.label ?? "No mood"}</Tag><p className="k-text">{str(it.f.note) || "No note."}</p></> : <Empty>No check-in that day.</Empty>}</Section>;
}
export function MoodPatternsLeft() {
  const all = useItems("mood", "checkin");
  const avg = useMemo(() => {
    const s = Array(7).fill(0), n = Array(7).fill(0);
    for (const e of all ?? []) { const v = num(e.f.mood); if (!v || !e.date) continue; const w = (fromYmd(e.date).getDay() + 6) % 7; s[w] += v; n[w]++; }
    return s.map((x, i) => (n[i] ? x / n[i] : 0));
  }, [all]);
  return (
    <>
      <PageHead eyebrow="Mood · Patterns" title="Your week, on average" />
      <div className="m-bars">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => <div key={d}><i style={{ height: `${(avg[i] / 5) * 100}%`, background: moodColour(Math.round(avg[i])) ?? "#EBD3B0" }} /><small>{d}</small></div>)}</div>
    </>
  );
}
export function MoodPatternsRight() {
  const all = useItems("mood", "checkin");
  const lifts = (all ?? []).filter(e => num(e.f.mood) >= 4 && e.f.note).slice(0, 6), weighs = (all ?? []).filter(e => num(e.f.mood) <= 2 && e.f.note).slice(0, 6);
  const list = (a: Item[], empty: string) => a.length ? <ul className="k-plain">{a.map(e => <li key={e.id}>{str(e.f.note)} <small>{prettyDay(e.date)}</small></li>)}</ul> : <Empty>{empty}</Empty>;
  return <><Section title="What lifts you">{list(lifts, "Notes from your good days show here.")}</Section><Section title="What weighs">{list(weighs, "Notes from harder days show here.")}</Section></>;
}

// ================= Gratitude =================
export function GratitudeTodayLeft() {
  const [day, setDay] = useDay("gratitude");
  const it = useDayItem("gratitude", "day", day);
  const [v, setV] = useState(["", "", ""]);
  useEffect(() => { setV(it && Array.isArray(it.f.things) ? [0, 1, 2].map(i => str((it.f.things as string[])[i])) : ["", "", ""]); }, [it]);
  const save = () => setDayItem("gratitude", "day", day, { things: v.map(s => s.trim()) });
  return (
    <>
      <PageHead eyebrow="Gratitude · Today" title="Three good things" />
      <DayNav day={day} setDay={setDay} />
      <ol className="g-three">{v.map((x, i) => <li key={i}><input className="k-in" value={x} aria-label={`Good thing ${i + 1}`} placeholder={["The first good thing…", "Another one…", "And one more…"][i]}
        onChange={e => setV(p => p.map((y, j) => (j === i ? e.target.value : y)))} onBlur={save} /></li>)}</ol>
    </>
  );
}
export function GratitudeTodayRight() {
  const all = useItems("gratitude", "day");
  const days = (all ?? []).filter(d => Array.isArray(d.f.things) && (d.f.things as string[]).some(Boolean));
  return <Section title="Before">{days.length ? <ul className="k-rows">{days.slice(0, 12).map(d => <li key={d.id} className="k-row"><div className="k-row-main"><div className="k-row-m">{prettyDay(d.date)}</div><ul className="k-plain">{(d.f.things as string[]).filter(Boolean).map((t, i) => <li key={i}>{t}</li>)}</ul></div></li>)}</ul> : <Empty>Your good things will collect here.</Empty>}</Section>;
}
/** Every good thing ever written, as separate slips. */
function useSlips() {
  const all = useItems("gratitude", "day");
  return useMemo(() => (all ?? []).flatMap(d => (Array.isArray(d.f.things) ? (d.f.things as string[]) : []).filter(Boolean).map((t, i) => ({ ...d, id: `${d.id}-${i}`, f: { text: t } }))), [all]);
}
export function GratitudeJarLeft() {
  const slips = useSlips();
  return <><PageHead eyebrow="Gratitude · The jar" title="The jar" />
    <Jar items={slips} empty="The jar fills as you write three good things." render={it => <><b className="lib-t">{str(it.f.text)}</b><small>{prettyDay(it.date)}</small></>} /></>;
}
export function GratitudeJarRight() {
  const slips = useSlips();
  return <Section title={`All of them · ${slips.length}`}>{slips.length ? <ul className="k-plain">{slips.map(s => <li key={s.id}>{str(s.f.text)} <small>{prettyDay(s.date)}</small></li>)}</ul> : <Empty>Nothing in the jar yet.</Empty>}</Section>;
}

