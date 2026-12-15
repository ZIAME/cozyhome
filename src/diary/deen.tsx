"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, setSetting, type Item, type PrayerStatus, type SalahDay } from "@/lib/db";
import { FIVE, currentPrayer, dayTimes, nextPrayer } from "@/lib/prayer";
import { NONE, breakOn, isDone, type PState } from "@/lib/salah";
import { madeOneUp, saveBreak, setQadaExtra, startBreak, useSalahWorld, type SalahWorld } from "@/lib/salah-live";
import { fmtMin, fromYmd, todayStr } from "@/lib/dates";
import { FALLBACK, useProfile } from "@/lib/profile";
import { addItem, removeItem, str, updateItem, useItems } from "@/lib/items";
import { useShared } from "@/lib/shared";
import { SURAHS } from "@/data/surahs";
import { TRANSLATION, MUSHAF_PAGES } from "@/data/ayat";
import { NEW_MARK, ayahOfDay, markText, progressOf, ramadan, type Bookmark, type QuranBook } from "@/lib/quran";
import { LIBRARY, anotherTopic } from "@/data/library";
import { useTopicOfDay } from "@/lib/topic";
import { AutoText, DayNav, DeleteButton, Empty, MonthGrid, PageHead, Section, Tag, monthStart, prettyDay, streaks, useDay, useShowSide } from "./kit";
import { useHideStreaks, StreakToggle } from "./privacy";
import { ReportMistake } from "@/components/Report";
import { Doodle } from "./doodle";

// ================= Salah =================
const EXTRAS = [["witr", "Witr"], ["tahajjud", "Tahajjud"], ["sunnah", "Sunnah"]] as const;
const emptyDay = (date: string): SalahDay => ({ date, p: {}, x: {} });
const STICKER: Partial<Record<PState, string>> = { prayed: "Prayed", late: "Prayed late", madeup: "Made up", excused: "Excused", owed: "Owed" };

async function setStatus(day: string, k: string, s: PrayerStatus | null) {
  const cur = (await db.salah.get(day)) ?? emptyDay(day);
  const p = { ...cur.p }; if (s) p[k] = s; else delete p[k];
  await db.salah.put({ ...cur, p });
}

export function SalahLeft() {
  const [day, setDay] = useDay("salah");
  const w = useSalahWorld();
  const d = w.days.get(day);
  const { profile } = useProfile();
  const where = profile ?? FALLBACK;
  const P = useMemo(() => dayTimes(fromYmd(day), where.place, where.prayer), [day, where]);
  const extra = async (k: (typeof EXTRAS)[number][0]) => {
    const cur = (await db.salah.get(day)) ?? emptyDay(day);
    await db.salah.put({ ...cur, x: { ...cur.x, [k]: !cur.x[k] } });
  };
  const states = FIVE.map(k => w.state(day, k));
  const n = states.filter(isDone).length, ex = states.filter(st => st === "excused").length;
  return (
    <>
      <PageHead eyebrow="Deen · Salah" title="Salah" desc="Tap a prayer when you’ve prayed it. Anything missed is kept as qada to make up." />
      <DayNav day={day} setDay={setDay} />
      <ul className="s-list">
        {FIVE.map((k, i) => {
          const st = states[i], done = isDone(st);
          return (
            <li key={k} className={"s-row " + st}>
              <div className="s-name"><b>{k}</b><small>{st === "upcoming" ? `from ${fmtMin(P[k])}` : fmtMin(P[k])}</small></div>
              <div className="s-act">
                {done && <>
                  {st !== "madeup" && <button className={"s-late" + (st === "late" ? " on" : "")} aria-pressed={st === "late"} onClick={() => setStatus(day, k, st === "late" ? "ontime" : "late")}>late?</button>}
                  <button className={"s-stk " + st} onClick={() => setStatus(day, k, null)} aria-label={`${k}: ${STICKER[st]}. Tap to undo.`}>{STICKER[st]} ✓</button>
                </>}
                {st === "excused" && <span className="s-stk excused">Excused</span>}
                {(st === "now" || st === "owed" || st === "blank") && <>
                  {st === "owed" && <span className="s-stk owed">Owed</span>}
                  <button className="s-pray" onClick={() => setStatus(day, k, "ontime")} aria-label={`I prayed ${k}`}><i />Prayed</button>
                </>}
                {st === "upcoming" && <span className="s-soon">not yet</span>}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="s-extras">
        {EXTRAS.map(([k, label]) => <button key={k} role="checkbox" aria-checked={!!d?.x[k]} className={"k-chip" + (d?.x[k] ? " on" : "")} onClick={() => extra(k)}>{label}</button>)}
        <span className="s-count">{ex === 5 ? "break day" : `${n}/${5 - ex} prayed`}</span>
      </div>
      <BreakBox day={day} w={w} />
    </>
  );
}

/** Break days, discreetly: start one, end it, and choose the first and last excused prayer. */
function BreakBox({ day, w }: { day: string; w: SalahWorld }) {
  const b = breakOn(day, w.breaks);
  const open = w.breaks.find(x => !x.end);
  const cur = currentPrayer(w.now.P, w.now.min);
  const isToday = day === w.now.today;
  // starting now: the prayer whose time it is is excused too (adjust it if your madhab says otherwise)
  const firstFrom = isToday ? (cur && !cur.dayOffset ? cur.name : nextPrayer(w.now.P, w.now.min).name) : "Fajr";
  const lastTo = isToday ? (() => { const i = cur && !cur.dayOffset ? FIVE.indexOf(cur.name) : FIVE.findIndex(k => w.now.P[k] > w.now.min); return i <= 0 ? NONE : FIVE[i - 1]; })() : "Isha";
  if (!b) return (
    <div className="s-break">
      {open && open.start < day ? null : <button className="k-link" onClick={() => startBreak(day, firstFrom)}>Start break days from {isToday ? "now" : "this day"}</button>}
      <small>Break days excuse your prayers and never break a streak.</small>
    </div>
  );
  const days = Math.round((fromYmd(day).getTime() - fromYmd(b.start).getTime()) / 864e5) + 1;
  return (
    <div className="s-break on">
      <div className="s-break-h"><b>Break days</b><small>{prettyDay(b.start)}{b.end ? ` – ${prettyDay(b.end)}` : ` · day ${days}`}</small></div>
      {day === b.start && <PrayerChips label="Excused from" value={b.from ?? "Fajr"} set={v => saveBreak({ ...b, from: v })} />}
      {b.end && day === b.end && <PrayerChips label="Excused until" value={b.to ?? "Isha"} none set={v => saveBreak({ ...b, to: v })} />}
      <div className="k-actions">
        {!b.end && <button className="k-btn sm" onClick={() => saveBreak({ ...b, end: day, to: day === w.now.today ? lastTo : "Isha" })}>They ended {day === w.now.today ? "today" : "this day"}</button>}
        {b.end && <button className="k-link" onClick={() => saveBreak({ ...b, end: undefined, to: undefined })}>Still going</button>}
        <DeleteButton label="Remove these break days" onDelete={() => b.id && removeItem(b.id)} />
      </div>
      <small className="s-hint">Depending on your madhab, a prayer whose time had begun may still be owed. Choose the first and last excused prayer.</small>
    </div>
  );
}
function PrayerChips({ label, value, set, none }: { label: string; value: string; set: (v: string) => void; none?: boolean }) {
  return (
    <div className="s-chips" role="radiogroup" aria-label={label}><span>{label}</span>
      {none && <button role="radio" aria-checked={value === NONE} className={"k-chip" + (value === NONE ? " on" : "")} onClick={() => set(NONE)}>none</button>}
      {FIVE.map(k => <button key={k} role="radio" aria-checked={value === k} className={"k-chip" + (value === k ? " on" : "")} onClick={() => set(k)}>{k}</button>)}
    </div>
  );
}

const REST = "#DDD6E3";
const HEAT = ["#F3E2C8", "#F2D27A", "#EDB55B", "#E39543", "#D97B33", "#C0601F"];
export function SalahRight() {
  const [day, setDay] = useDay("salah");
  const showSide = useShowSide();
  const [month, setMonth] = useShared("salah:month", monthStart(todayStr()));
  const w = useSalahWorld();
  const hidden = useHideStreaks();
  const count = (d: string) => FIVE.filter(k => isDone(w.state(d, k))).length;
  const { cur, best } = streaks(w.summary.full, w.summary.rest);
  return (
    <>
      <QadaBox w={w} />
      <Section title="This month" aside={<StreakToggle />}>
        <MonthGrid month={month} setMonth={setMonth} selected={day} onPick={d => { if (d <= todayStr()) { setDay(d); showSide("left"); } }}
          paint={d => (w.summary.rest.has(d) ? REST : w.days.has(d) || w.summary.full.has(d) ? HEAT[count(d)] : null)} label={d => `${prettyDay(d)}: ${w.summary.rest.has(d) ? "break day" : `${count(d)} of 5`}`} />
        <div className="k-legend">{HEAT.map((c, i) => <span key={i}><i style={{ background: c }} />{i}</span>)}<span><i style={{ background: REST }} />break</span></div>
      </Section>
      {!hidden && <div className="k-stats">
        <div><b>{cur}</b><small>day streak, all five</small></div>
        <div><b>{best}</b><small>best streak</small></div>
      </div>}
      <p className="k-note">Tap a day to fill it in. Break days never break a streak.</p>
    </>
  );
}

/** Qada to make up: every owed prayer, ticked down one at a time (oldest first). */
function QadaBox({ w }: { w: SalahWorld }) {
  const [more, setMore] = useState(false);
  const left = w.qada;
  return (
    <section className="s-qada" aria-label="Qada to make up">
      <div className="s-qada-n"><b>{left}</b><span>Qada to make up</span></div>
      {left > 0 ? <button className="k-btn sm" onClick={() => madeOneUp(w)}>I made one up</button> : <small>All caught up, alhamdulillah.</small>}
      {left > 0 && w.owed[0] && w.extra === 0 && <small>Next: {w.owed[0].k}, {prettyDay(w.owed[0].date)}</small>}
      <button className="k-link" onClick={() => setMore(m => !m)} aria-expanded={more}>{more ? "Done" : "Owed from before?"}</button>
      {more && <div className="s-qada-more">
        <small>Prayers owed from before you started here:</small>
        <div className="s-step"><button className="k-arrow" aria-label="One fewer" onClick={() => setQadaExtra(w.extra - 1)}>−</button><b>{w.extra}</b><button className="k-arrow" aria-label="One more" onClick={() => setQadaExtra(w.extra + 1)}>+</button>
          <button className="k-link" onClick={() => setQadaExtra(w.extra + 5)}>+5 (a day)</button></div>
      </div>}
    </section>
  );
}

// ================= Quran =================
type Verse = [string, string];
let quranCache: Promise<Verse[][]> | null = null;
/** The whole text, fetched once when a Quran page opens (public/quran/en.json, ~2 MB, cached for offline use). */
export function useQuran() {
  const [q, setQ] = useState<Verse[][] | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    quranCache ??= fetch("quran/en.json").then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
    quranCache.then(setQ, () => { quranCache = null; setErr(true); });
  }, []);
  return { q, err };
}
const surahName = (n: number) => SURAHS[n - 1]?.[0] ?? `Surah ${n}`;
/** A day counts toward the Quran streak when you move your bookmark or write a reflection. */
async function setReadToday() {
  const t = todayStr();
  const has = await db.items.where("[tracker+kind+date]").equals(["deen", "read", t]).first();
  if (!has) await addItem("deen", "read", {}, { date: t });
}
/** Ask the diary to turn to another tab of this section. */
const useTurnTo = () => useShared<string | null>("diary:goto", null)[1];

export function QuranLeft() {
  const { q, err } = useQuran();
  const today = todayStr();
  const { s, a, b } = ayahOfDay(today);
  const [around, setAround] = useState(false);
  const refl = useItems("deen", "reflection");
  const mine = refl?.find(r => r.f.surah === s && r.f.ayah === a);
  const [, setEdit] = useShared<ReflTarget | null>("refl:target", null);
  const turn = useTurnTo();
  const from = around ? Math.max(1, a - 2) : a, to = around ? Math.min(SURAHS[s - 1][3], b + 2) : b;
  const write = () => { setEdit(mine ? { id: mine.id } : { s, a }); turn("reflections"); };
  return (
    <>
      <PageHead eyebrow="Deen · Quran" title="Ayah of the day" />
      {err && <Empty>Couldn’t load the Quran text. Check your connection once; after that it works offline.</Empty>}
      {!q && !err && <Empty>Opening the mushaf…</Empty>}
      {q && <>
        <figure className="q-ayah">
          {Array.from({ length: to - from + 1 }, (_, i) => from + i).map(n => {
            const ctx = n < a || n > b;
            return (
              <div key={n} className={"q-v" + (ctx ? " ctx" : "")}>
                <p className="q-ar" lang="ar" dir="rtl">{q[s - 1][n - 1][0]} <span className="q-num">﴿{n}﴾</span></p>
                <blockquote className="q-en">{q[s - 1][n - 1][1]}</blockquote>
              </div>
            );
          })}
          <figcaption>{surahName(s)} · {s}:{a}{b > a ? `–${b}` : ""}<small>{TRANSLATION} translation</small></figcaption>
        </figure>
        <div className="q-links">
          <button className="k-link" onClick={() => setAround(v => !v)} aria-pressed={around}>{around ? "Just the ayah" : "Read the verses around it"}</button>
          <ReportMistake what={`Quran text or translation, ${surahName(s)} ${s}:${a}`} details={`Translation shown: ${q[s - 1][a - 1][1]}`} />
        </div>
        {mine ? <div className="q-mine"><small>Your reflection</small><p className="ink">{str(mine.f.text)}</p><button className="k-link" onClick={write}>Keep writing →</button></div>
          : <button className="k-btn q-write" onClick={write}>Write about this ayah →</button>}
      </>}
    </>
  );
}

// ---- bookmark, khatams, Ramadan goal ----
const BOOK = "deen:quranBook";
const OLD = "deen:quran";
function useBook(): QuranBook | undefined {
  return useLiveQuery(async () => {
    const v = (await db.settings.get(BOOK))?.value as QuranBook | undefined;
    if (v) return v;
    // carry over the old surah checklist: the bookmark goes to the furthest surah you'd reached
    const old = ((await db.settings.get(OLD))?.value ?? {}) as Record<number, { done?: boolean; at?: number }>;
    const n = Math.max(0, ...Object.entries(old).filter(([, p]) => p.done || p.at).map(([k]) => Number(k)));
    return { mark: n ? { ...NEW_MARK, surah: n, ayah: old[n].done ? SURAHS[n - 1][3] : old[n].at || 1 } : NEW_MARK, khatams: [] };
  }, []);
}
const saveBook = async (b: QuranBook) => { await setSetting(BOOK, b); };

export function QuranRight() {
  const book = useBook();
  const [editing, setEditing] = useState(false);
  if (!book) return null;
  const m = book.mark, p = progressOf(m);
  const setMark = async (mark: Bookmark) => { await saveBook({ ...book, mark }); await setReadToday(); };
  const finish = () => saveBook({ ...book, mark: { ...NEW_MARK, mode: m.mode }, khatams: [...book.khatams, todayStr()] });
  return (
    <>
      <section className="q-book">
        <span className="q-ribbon" aria-hidden="true" />
        <small>Where I stopped</small>
        <b className="ink">{markText(m)}</b>
        <div className="q-prog"><div className="q-bar"><i style={{ width: `${Math.round(p.frac * 100)}%` }} /></div><span>Juz {p.juz} of 30</span></div>
        <div className="k-actions">
          <button className="k-btn sm" onClick={() => setEditing(e => !e)} aria-expanded={editing}>{editing ? "Done" : "Move my bookmark"}</button>
          {!editing && <Nudge m={m} set={setMark} />}
        </div>
        {editing && <MarkEditor m={m} set={setMark} />}
      </section>
      <Section title={`Khatam #${book.khatams.length + 1}`}>
        <p className="k-note">{book.khatams.length ? `You’ve finished the Quran ${book.khatams.length === 1 ? "once" : `${book.khatams.length} times`} here. Last: ${prettyDay(book.khatams[book.khatams.length - 1])}.` : "Finish the whole Quran and start the next one."}</p>
        <DeleteButton label="I finished the Quran" confirm="Tap again: khatam done ✓" className="k-btn ghost" onDelete={finish} />
      </Section>
      <RamadanGoal book={book} p={p} />
    </>
  );
}
function Nudge({ m, set }: { m: Bookmark; set: (m: Bookmark) => void }) {
  if (m.mode === "juz") return m.juz < 30 ? <button className="k-link" onClick={() => set({ ...m, juz: m.juz + 1 })}>Next para →</button> : null;
  if (m.mode === "page") return m.page < MUSHAF_PAGES ? <button className="k-link" onClick={() => set({ ...m, page: m.page + 1 })}>+1 page</button> : null;
  return null;
}
function MarkEditor({ m, set }: { m: Bookmark; set: (m: Bookmark) => void }) {
  const p = progressOf(m);
  // switching how you count keeps roughly the same place
  const mode = (mode: Bookmark["mode"]) => set({ ...m, mode, juz: p.juz, page: m.mode === "page" ? m.page : Math.max(1, Math.round(p.frac * MUSHAF_PAGES)) });
  return (
    <div className="q-edit">
      <div className="k-chips" role="radiogroup" aria-label="Count by">
        {([["ayah", "Surah & ayah"], ["juz", "Para"], ["page", "Page"]] as const).map(([k, l]) =>
          <button key={k} role="radio" aria-checked={m.mode === k} className={"k-chip" + (m.mode === k ? " on" : "")} onClick={() => mode(k)}>{l}</button>)}
      </div>
      {m.mode === "ayah" && <div className="q-pick"><SurahPicker value={m.surah} onChange={s => set({ ...m, surah: s, ayah: 1 })} /><AyahStepper surah={m.surah} value={m.ayah} onChange={a => set({ ...m, ayah: a })} /></div>}
      {m.mode === "juz" && <div className="q-juz">{Array.from({ length: 30 }, (_, i) => i + 1).map(j =>
        <button key={j} className={"q-j" + (j === m.juz ? " on" : j < m.juz ? " done" : "")} aria-pressed={j === m.juz} onClick={() => set({ ...m, juz: j })}>{j}</button>)}</div>}
      {m.mode === "page" && <Stepper label="Page" value={m.page} min={1} max={MUSHAF_PAGES} onChange={page => set({ ...m, page })} />}
    </div>
  );
}
function RamadanGoal({ book, p }: { book: QuranBook; p: { juz: number; frac: number } }) {
  const today = todayStr();
  const r = useMemo(() => ramadan(today), [today]);
  const daysTo = (d: string) => Math.round((fromYmd(d).getTime() - fromYmd(today).getTime()) / 864e5);
  const left = 30 - p.frac * 30;
  return (
    <div className="bk-row q-goal">
      <div><b>Ramadan khatam</b>
        <small>{!book.ramadanGoal ? "Aim to finish the Quran by Eid." : r.inRamadan
          ? `${daysTo(r.eid)} days to Eid: about ${(left / Math.max(1, daysTo(r.eid))).toFixed(1).replace(/\.0$/, "")} juz a day.`
          : `Ramadan starts in about ${daysTo(r.start)} days (${prettyDay(r.start)}). A juz a day finishes it.`}</small></div>
      <button className={"sw" + (book.ramadanGoal ? " on" : "")} role="switch" aria-checked={!!book.ramadanGoal} aria-label="Ramadan khatam goal" onClick={() => saveBook({ ...book, ramadanGoal: !book.ramadanGoal })}><i /></button>
    </div>
  );
}

// ---- pickers, drawn on the page instead of native controls ----
export function SurahPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("click", away); return () => document.removeEventListener("click", away);
  }, [open]);
  const q = f.trim().toLowerCase();
  const list = SURAHS.map((s, i) => [s, i + 1] as const).filter(([s, n]) => !q || String(n) === q || s[0].toLowerCase().includes(q) || s[1].toLowerCase().includes(q));
  return (
    <div className="sp" ref={ref}>
      <button type="button" className="sp-btn" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <span className="sp-n">{value}</span><b>{surahName(value)}</b><span className="sp-ar" lang="ar">{SURAHS[value - 1][2]}</span><span aria-hidden="true">▾</span>
      </button>
      {open && <div className="sp-pop">
        <input className="k-in" autoFocus placeholder="Find a surah" aria-label="Find a surah" value={f} onChange={e => setF(e.target.value)} />
        <ul role="listbox" aria-label="Surahs">
          {list.map(([s, n]) => <li key={n}><button type="button" role="option" aria-selected={n === value} className={n === value ? "on" : ""} onClick={() => { onChange(n); setOpen(false); setF(""); }}>
            <span className="sp-n">{n}</span><b>{s[0]}</b><small>{s[1]}</small></button></li>)}
        </ul>
      </div>}
    </div>
  );
}
function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const [txt, setTxt] = useState(String(value));
  useEffect(() => setTxt(String(value)), [value]);
  const commit = (v: string) => { const n = Math.min(max, Math.max(min, parseInt(v, 10) || min)); setTxt(String(n)); if (n !== value) onChange(n); };
  return (
    <div className="st"><span>{label}</span>
      <button type="button" className="k-arrow" aria-label={`${label}: one less`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <input inputMode="numeric" aria-label={label} value={txt} onChange={e => setTxt(e.target.value.replace(/\D/g, ""))} onBlur={e => commit(e.target.value)} onKeyDown={e => { if (e.key === "Enter") commit((e.target as HTMLInputElement).value); }} />
      <small>of {max}</small>
      <button type="button" className="k-arrow" aria-label={`${label}: one more`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}
const AyahStepper = ({ surah, value, onChange }: { surah: number; value: number; onChange: (n: number) => void }) =>
  <Stepper label="Ayah" value={Math.min(value, SURAHS[surah - 1][3])} min={1} max={SURAHS[surah - 1][3]} onChange={onChange} />;

// ================= Reflections =================
/** What the reflection page is writing: an existing reflection, or a new one about an ayah. */
type ReflTarget = { id: string } | { s: number; a: number };
const surahNo = (v: unknown) => (typeof v === "number" ? v : parseInt(str(v), 10) || 0);

/** Writing saves itself as you go (a moment after you stop typing, and when you leave the page). */
export function ReflectionsLeft() {
  const { q } = useQuran();
  const [target, setTarget] = useShared<ReflTarget | null>("refl:target", null);
  const refl = useItems("deen", "reflection");
  const editing = target && "id" in target ? refl?.find(r => r.id === target.id) : undefined;
  const start = target && "s" in target ? target : ayahOfDay(todayStr());
  const [id, setId] = useState<string | null>(null);
  const [s, setS] = useState(1), [a, setA] = useState(1), [text, setText] = useState("");
  const [saved, setSaved] = useState<"" | "saving" | "saved">("");
  // load what the page should show
  const key = target ? ("id" in target ? target.id : `${target.s}:${target.a}`) : "today";
  const loadedKey = useRef<string | null>(null);
  useEffect(() => {
    if (loadedKey.current === key || (target && "id" in target && !editing)) return;
    loadedKey.current = key;
    if (editing) { setId(editing.id); setS(surahNo(editing.f.surah) || 1); setA(Number(editing.f.ayah) || 1); setText(str(editing.f.text)); }
    else { setId(null); setS(start.s); setA(start.a); setText(""); }
    setSaved("");
  }, [key, editing]); // eslint-disable-line react-hooks/exhaustive-deps

  const latest = useRef({ id, s, a, text }); latest.current = { id, s, a, text };
  const timer = useRef<number | undefined>(undefined);
  const flush = useCallback(async () => {
    clearTimeout(timer.current); timer.current = undefined;
    const v = latest.current;
    if (!v.text.trim() && !v.id) return;
    if (v.id) await updateItem(v.id, { surah: v.s, ayah: v.a, text: v.text });
    else { const it = await addItem("deen", "reflection", { surah: v.s, ayah: v.a, text: v.text }, { date: todayStr() }); latest.current.id = it.id; setId(it.id); setTarget({ id: it.id }); loadedKey.current = it.id; }
    await setReadToday(); setSaved("saved");
  }, [setTarget]);
  const change = (patch: Partial<{ s: number; a: number; text: string }>) => {
    if (patch.s !== undefined) setS(patch.s); if (patch.a !== undefined) setA(patch.a); if (patch.text !== undefined) setText(patch.text);
    latest.current = { ...latest.current, ...patch };
    setSaved("saving"); clearTimeout(timer.current); timer.current = window.setTimeout(flush, 700);
  };
  useEffect(() => () => { if (timer.current) flush(); }, [flush]);
  const max = SURAHS[s - 1][3];
  const verse = q?.[s - 1]?.[Math.min(a, max) - 1];
  return (
    <>
      <PageHead eyebrow="Deen · Reflections" title={id ? "My reflection" : "A new reflection"}>
        <span className={"r-saved " + saved} role="status">{saved === "saving" ? "Saving…" : saved === "saved" ? "Saved ✓" : ""}</span>
      </PageHead>
      <div className="q-pick"><SurahPicker value={s} onChange={n => change({ s: n, a: 1 })} /><AyahStepper surah={s} value={a} onChange={n => change({ a: n })} /></div>
      {verse && <blockquote className="r-verse"><p className="q-ar" lang="ar" dir="rtl">{verse[0]}</p><p>{verse[1]}</p><small>{surahName(s)} {s}:{a} · {TRANSLATION}</small></blockquote>}
      <textarea className="ruled ink" aria-label="Your reflection" placeholder="What does this ayah say to you today?" value={text} onChange={e => change({ text: e.target.value })} onBlur={() => timer.current && flush()} rows={7} />
      {id && <div className="k-actions"><button className="k-link" onClick={async () => { await flush(); setTarget(null); loadedKey.current = null; }}>Start a new page</button></div>}
    </>
  );
}
export function ReflectionsRight() {
  const [q, setQ] = useShared("refl:q", "");
  const [target, setTarget] = useShared<ReflTarget | null>("refl:target", null);
  const showSide = useShowSide();
  const all = useItems("deen", "reflection");
  const f = q.trim().toLowerCase();
  const rows = (all ?? []).filter(it => { if (!f) return true; const n = surahNo(it.f.surah); return String(n) === f || surahName(n).toLowerCase().includes(f) || str(it.f.text).toLowerCase().includes(f); });
  const today = ayahOfDay(todayStr());
  return (
    <>
      <input className="k-in r-search" placeholder="Search your reflections" aria-label="Search reflections by surah or words" value={q} onChange={e => setQ(e.target.value)} />
      {all && !all.length && <div className="r-empty"><p>Nothing written yet.</p><button className="k-btn" onClick={() => { setTarget({ s: today.s, a: today.a }); showSide("left"); }}>Start with today’s ayah →</button></div>}
      {all && all.length > 0 && !rows.length && <Empty>Nothing matches “{q}”.</Empty>}
      <ul className="r-list">
        {rows.map(it => {
          const n = surahNo(it.f.surah), on = !!target && "id" in target && target.id === it.id;
          return (
            <li key={it.id} className={on ? "on" : ""}>
              <button className="r-card" onClick={() => { setTarget({ id: it.id }); showSide("left"); }}>
                <span className="r-ref">{surahName(n)}{it.f.ayah ? ` ${n}:${it.f.ayah}` : ""}</span><small>{prettyDay(it.date)}</small>
                <p className="ink">{str(it.f.text) || "…"}</p>
              </button>
              <DeleteButton label="×" onDelete={() => { removeItem(it.id); if (on) setTarget(null); }} />
            </li>
          );
        })}
      </ul>
      {(all?.length ?? 0) < 4 && <Doodle kind="pen" note="one ayah at a time" />}
    </>
  );
}

// ================= Learn (the Deen library of topics) =================
const STATUSES = ["To research", "Researching", "Done"];
/** A few well-known places to read, per category. Suggestions only: a teacher you trust comes first. */
const SOURCES: Record<string, { t: string; url?: string }[]> = {
  Prophets: [{ t: "Stories of the Prophets, Ibn Kathir" }],
  Seerah: [{ t: "The Sealed Nectar, Safiur Rahman Mubarakpuri" }, { t: "Muhammad: His Life Based on the Earliest Sources, Martin Lings" }],
  Sahabah: [{ t: "Men Around the Messenger, Khalid Muhammad Khalid" }],
  Hadith: [{ t: "Riyad as-Salihin, Imam an-Nawawi" }, { t: "sunnah.com", url: "https://sunnah.com" }],
  History: [{ t: "Lost Islamic History, Firas Alkhateeb" }],
  Tafsir: [{ t: "Tafsir Ibn Kathir (abridged)" }, { t: "quran.com (tafsir under each ayah)", url: "https://quran.com" }],
  "Women of Islam": [{ t: "Great Women of Islam, Mahmood Ahmad Ghadanfar" }],
};
export function LibraryLeft() {
  const [cat, setCat] = useShared<string>("lib:cat", "");
  const [pick, setTopic] = useTopicOfDay();
  const research = useItems("deen", "research");
  const added = !!research?.some(r => r.f.title === pick.title);
  const showSide = useShowSide();
  const roll = () => setTopic(anotherTopic(cat, pick.title));
  return (
    <>
      <PageHead eyebrow="Deen · Learn" title="Today’s topic" desc="A topic to learn about today. Titles only: read about it from a trusted teacher or book." />
      <div className="k-chips">
        <button className={"k-chip" + (!cat ? " on" : "")} onClick={() => setCat("")}>Anything</button>
        {LIBRARY.map(c => <button key={c.id} className={"k-chip" + (cat === c.id ? " on" : "")} onClick={() => setCat(c.id)}>{c.id}</button>)}
      </div>
      <div className="lib-card">
        <span className="washi" aria-hidden="true" />
        <Tag tone="soft">{pick.cat}</Tag><b className="lib-t">{pick.title}</b>
        <div className="k-actions">
          <button className="k-btn" disabled={added} onClick={async () => { await addItem("deen", "research", { title: pick.title, category: pick.cat, status: STATUSES[0] }); showSide("right"); }}>{added ? "On my list ✓" : "Add to my list"}</button>
          <button className="k-btn ghost" onClick={roll}>Something else</button>
        </div>
        {SOURCES[pick.cat] && <div className="lib-src"><small>Where to read</small>
          <ul>{SOURCES[pick.cat].map(x => <li key={x.t}>{x.url ? <a href={x.url} target="_blank" rel="noopener noreferrer">{x.t}</a> : x.t}</li>)}</ul></div>}
        <ReportMistake what={`Learn topic (${pick.cat})`} details={`Topic shown: ${pick.title}`} />
      </div>
    </>
  );
}
export function LibraryRight() {
  const all = useItems("deen", "research");
  const [open, setOpen] = useState<string | null>(null);
  const [add, setAdd] = useState("");
  const rows = [...(all ?? [])].sort((x, y) => STATUSES.indexOf(str(x.f.status)) - STATUSES.indexOf(str(y.f.status)));
  const next = (it: Item) => updateItem(it.id, { status: STATUSES[(Math.max(0, STATUSES.indexOf(str(it.f.status))) + 1) % STATUSES.length] });
  return (
    <>
      <h3 className="k-h3">My list</h3>
      <form className="lib-add" onSubmit={async e => { e.preventDefault(); if (!add.trim()) return; await addItem("deen", "research", { title: add.trim(), status: STATUSES[0] }); setAdd(""); }}>
        <input className="k-in" placeholder="Add your own topic" aria-label="Add your own topic" value={add} onChange={e => setAdd(e.target.value)} />
        <button className="k-btn sm" disabled={!add.trim()}>Add</button>
      </form>
      {all && !all.length && <Empty>Topics you add show here. Tap a topic to write what you learned.</Empty>}
      <ul className="lib-list">
        {rows.map(it => {
          const st = STATUSES.includes(str(it.f.status)) ? str(it.f.status) : STATUSES[0];
          return (
            <li key={it.id} className={"st-" + STATUSES.indexOf(st)}>
              <div className="lib-row">
                <button className="lib-stk" onClick={() => next(it)} aria-label={`${str(it.f.title)}: ${st}. Tap to change.`}>{st === "Done" ? "Done ✓" : st}</button>
                <button className="lib-title" onClick={() => setOpen(o => (o === it.id ? null : it.id))} aria-expanded={open === it.id}><b>{str(it.f.title)}</b>{it.f.category ? <small>{str(it.f.category)}</small> : null}</button>
              </div>
              {open === it.id && <div className="lib-notes">
                <AutoText label="What I learned" value={str(it.f.notes)} onSave={v => updateItem(it.id, { notes: v })} rows={5} placeholder="What I learned, and from whom" />
                <AutoText label="Sources" value={str(it.f.sources)} onSave={v => updateItem(it.id, { sources: v })} rows={2} placeholder="Books, lectures, teachers" />
                <DeleteButton label="Remove from my list" onDelete={() => removeItem(it.id)} />
              </div>}
            </li>
          );
        })}
      </ul>
      {(all?.length ?? 0) < 5 && <Doodle kind="moon" note="seek knowledge, gently" />}
    </>
  );
}
