"use client";
/**
 * Building blocks for diary pages: a page heading, a form built from field definitions, lists, a kanban board,
 * a month calendar, a jar to pull random things from, and small helpers. Tracker pages are mostly made of these.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { Item } from "@/lib/db";
import { addItem, removeItem, str, updateItem, useItems } from "@/lib/items";
import { addDays, fromYmd, todayStr, ymd } from "@/lib/dates";
import { useShared } from "@/lib/shared";

// ---------- headings ----------
export function PageHead({ eyebrow, title, desc, children }: { eyebrow?: string; title: string; desc?: string; children?: React.ReactNode }) {
  return (
    <div className="k-head">
      {eyebrow && <div className="p-eye">{eyebrow}</div>}
      <h2 className="k-title">{title}</h2>
      {desc && <p className="k-desc">{desc}</p>}
      {children}
    </div>
  );
}
export const Section = ({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) => (
  <section className="k-sec"><div className="k-sec-h"><h3>{title}</h3>{aside}</div>{children}</section>
);
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="k-empty">{children}</p>;

// ---------- fields & forms ----------
export type Field = {
  key: string; label: string;
  type?: "text" | "textarea" | "date" | "time" | "number" | "url" | "select" | "tags" | "tel" | "email";
  options?: string[]; placeholder?: string; required?: boolean; rows?: number;
};
export type Values = Record<string, unknown>;

/** On touch screens the keyboard covers half the screen: once it's up, bring the field you're typing in into view. */
export const keepInView = (e: React.FocusEvent<HTMLElement>) => {
  const el = e.currentTarget;
  if (typeof matchMedia === "undefined" || !matchMedia("(pointer:coarse)").matches) return;
  setTimeout(() => { try { el.scrollIntoView({ block: "center", behavior: "smooth" }); } catch { el.scrollIntoView(); } }, 320);
};

/** A text box that grows with what you write, so long sentences stay in sight. `oneLine` keeps Enter as "add". */
export function GrowText({ id, value, onChange, placeholder, rows = 1, oneLine, className = "k-in", onBlur, label }: {
  id?: string; value: string; onChange: (v: string) => void; placeholder?: string; rows?: number; oneLine?: boolean; className?: string;
  onBlur?: () => void; label?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const el = ref.current; if (!el) return; el.style.height = "auto"; el.style.height = `${el.scrollHeight + 2}px`; }, [value]);
  return <textarea ref={ref} id={id} className={className + " grow"} rows={rows} placeholder={placeholder} value={value} onFocus={keepInView} onBlur={onBlur} aria-label={label}
    onChange={e => onChange(oneLine ? e.target.value.replace(/\n/g, " ") : e.target.value)}
    onKeyDown={oneLine ? e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } } : undefined} />;
}

export function FieldInput({ field, value, onChange, id }: { field: Field; value: unknown; onChange: (v: unknown) => void; id: string }) {
  const t = field.type ?? "text";
  if (t === "textarea") return <GrowText id={id} rows={field.rows ?? 3} placeholder={field.placeholder} value={str(value)} onChange={onChange} />;
  if (t === "text") return <GrowText id={id} oneLine placeholder={field.placeholder} value={str(value)} onChange={onChange} />;
  if (t === "select") return (
    <select id={id} className="k-in" value={str(value)} onChange={e => onChange(e.target.value)}>
      {!field.required && <option value="">—</option>}
      {field.options?.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  );
  if (t === "number") return <input id={id} className="k-in" type="number" inputMode="decimal" placeholder={field.placeholder} onFocus={keepInView} value={value === undefined || value === "" ? "" : String(value)} onChange={e => onChange(e.target.value === "" ? "" : Number(e.target.value))} />;
  if (t === "tags") return <input id={id} className="k-in" placeholder={field.placeholder ?? "comma, separated"} onFocus={keepInView} value={Array.isArray(value) ? value.join(", ") : str(value)} onChange={e => onChange(e.target.value.split(",").map(s => s.trim()).filter(Boolean))} />;
  return <input id={id} className="k-in" type={t} placeholder={field.placeholder} onFocus={keepInView} value={str(value)} onChange={e => onChange(e.target.value)}
    {...(t === "tel" ? { inputMode: "tel" as const, autoComplete: "tel" } : t === "email" ? { inputMode: "email" as const, autoComplete: "email" } : {})} />;
}

let formSeq = 0;
/** A form for a list of fields. Calls onSubmit with the values; clears itself when `reset` is set. */
export function Form({ fields, initial, onSubmit, submit = "Add", onCancel, reset = true }: {
  fields: Field[]; initial?: Values; onSubmit: (v: Values) => unknown; submit?: string; onCancel?: () => void; reset?: boolean;
}) {
  const [v, setV] = useState<Values>(initial ?? {});
  const uid = useMemo(() => `f${++formSeq}`, []);
  const ok = fields.every(f => !f.required || str(v[f.key]).trim() !== "");
  return (
    <form className="k-form" onSubmit={async e => { e.preventDefault(); if (!ok) return; await onSubmit(v); if (reset) setV(initial ?? {}); }}>
      {fields.map(f => (
        <label key={f.key} className={"k-field" + (f.type === "textarea" || ((f.type ?? "text") === "text" && f.required) ? " wide" : "")} htmlFor={`${uid}-${f.key}`}>
          <span>{f.label}</span>
          <FieldInput id={`${uid}-${f.key}`} field={f} value={v[f.key]} onChange={x => setV(p => ({ ...p, [f.key]: x }))} />
        </label>
      ))}
      <div className="k-actions">
        <button type="submit" className="k-btn" disabled={!ok}>{submit}</button>
        {onCancel && <button type="button" className="k-btn ghost" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

/** Delete with a second tap instead of a dialog. */
export function DeleteButton({ onDelete, label = "Delete", confirm = "Tap again to delete", className = "k-link danger" }: { onDelete: () => void; label?: string; confirm?: string; className?: string }) {
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 3000); return () => clearTimeout(t); }, [sure]);
  return <button type="button" className={className + (sure ? " sure" : "")} onClick={() => { if (sure) { setSure(false); onDelete(); } else setSure(true); }}>{sure ? confirm : label}</button>;
}

/** A ruled textarea that saves itself a moment after you stop typing (and when you leave it). */
export function AutoText({ label, value, onSave, rows = 4, placeholder }: { label: string; value: string; onSave: (v: string) => unknown; rows?: number; placeholder?: string }) {
  const [v, setV] = useState(value);
  const [state, setState] = useState<"" | "saving" | "saved">("");
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef(v); latest.current = v;
  const save = useRef(onSave); save.current = onSave;
  const dirty = useRef(false);
  const flush = async () => { clearTimeout(timer.current); if (!dirty.current) return; dirty.current = false; await save.current(latest.current); setState("saved"); };
  useEffect(() => { if (!dirty.current) setV(value); }, [value]);
  useEffect(() => () => { if (dirty.current) { dirty.current = false; save.current(latest.current); } }, []);
  return (
    <label className="k-auto">
      <span>{label}<em className={"r-saved " + state}>{state === "saving" ? "Saving…" : state === "saved" ? "Saved ✓" : ""}</em></span>
      <textarea className="ruled ink" rows={rows} placeholder={placeholder} value={v} onBlur={flush} onFocus={keepInView}
        onChange={e => { setV(e.target.value); dirty.current = true; setState("saving"); clearTimeout(timer.current); timer.current = window.setTimeout(flush, 700); }} />
    </label>
  );
}

// ---------- lists ----------
export type ListProps = {
  tracker: string; kind: string; fields: Field[];
  title: (it: Item) => React.ReactNode;
  meta?: (it: Item) => React.ReactNode;
  body?: (it: Item) => React.ReactNode;
  /** Values every new item starts with (e.g. a status). */
  defaults?: Values;
  /** Give new items today's date (or the date field's value). */
  dated?: boolean | string;
  filter?: (it: Item) => boolean;
  sort?: (a: Item, b: Item) => number;
  empty: string; add?: string;
  /** Show the add form open (a list that is the page's main thing). */
  open?: boolean;
  actions?: (it: Item) => React.ReactNode;
};

/** A list of records with an add form and inline editing. */
export function ItemList({ tracker, kind, fields, title, meta, body, defaults, dated, filter, sort, empty, add = "Add", open, actions }: ListProps) {
  const all = useItems(tracker, kind);
  const [adding, setAdding] = useState(!!open);
  const [editing, setEditing] = useState<string | null>(null);
  const rows = useMemo(() => { let a = (all ?? []).filter(filter ?? (() => true)); if (sort) a = [...a].sort(sort); return a; }, [all, filter, sort]);
  const dateOf = (v: Values) => (typeof dated === "string" ? str(v[dated]) || todayStr() : dated ? todayStr() : undefined);
  return (
    <div className="k-list">
      {adding ? (
        <Form fields={fields} initial={defaults} submit={add} onCancel={open ? undefined : () => setAdding(false)}
          onSubmit={async v => { await addItem(tracker, kind, { ...defaults, ...v }, { date: dateOf(v) }); if (!open) setAdding(false); }} />
      ) : <button className="k-add" onClick={() => setAdding(true)}>+ {add}</button>}
      {all !== undefined && rows.length === 0 && <Empty>{empty}</Empty>}
      <ul className="k-rows">
        {rows.map(it => (
          <li key={it.id} className="k-row">
            {editing === it.id ? (
              <Form fields={fields} initial={it.f} submit="Save" reset={false} onCancel={() => setEditing(null)}
                onSubmit={async v => { await updateItem(it.id, v, { date: typeof dated === "string" ? str(v[dated]) || it.date : it.date }); setEditing(null); }} />
            ) : <>
              <div className="k-row-main">
                <div className="k-row-t">{title(it)}</div>
                {meta && <div className="k-row-m">{meta(it)}</div>}
                {body && body(it)}
              </div>
              <div className="k-row-a">
                {actions?.(it)}
                <button className="k-link" onClick={() => setEditing(it.id)}>Edit</button>
                <DeleteButton onDelete={() => removeItem(it.id)} />
              </div>
            </>}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- kanban ----------
export type BoardProps = {
  tracker: string; kind: string; columns: string[]; fields: Field[];
  title: (it: Item) => React.ReactNode; meta?: (it: Item) => React.ReactNode;
  /** A field to filter cards by (e.g. client). */
  filterBy?: string;
  add?: string;
  /** Cards are added elsewhere (BoardAdd on the facing page): the board shows no add button. */
  noAdd?: boolean;
  /** A per-card action, e.g. "Turn into a post →". */
  actions?: (it: Item) => React.ReactNode;
};

/** The add-a-card form, always open, for the page facing a board. New cards start in the first column. */
export function BoardAdd({ tracker, kind, columns, fields, add = "Add a card", title }: { tracker: string; kind: string; columns: string[]; fields: Field[]; add?: string; title?: string }) {
  const [added, setAdded] = useState("");
  return (
    <Section title={title ?? add}>
      <Form fields={fields} submit={add} onSubmit={async v => { await addItem(tracker, kind, { status: columns[0], ...v }); setAdded(`Added to ${columns[0]}.`); }} />
      <p className="k-note" role="status" aria-live="polite">{added}</p>
    </Section>
  );
}

type Lift = { id: string; title: React.ReactNode; x: number; y: number; dx: number; dy: number; w: number };

/** Columns of cards. Drag a card to another column (on touch screens, hold it first), or use its arrows. */
export function Board({ tracker, kind, columns, fields, title, meta, filterBy, add = "Add a card", noAdd, actions }: BoardProps) {
  const all = useItems(tracker, kind);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [over, setOver] = useState<string | null>(null);
  const [lift, setLift] = useState<Lift | null>(null);
  const liftRef = useRef<Lift | null>(null); liftRef.current = lift;
  const overRef = useRef<string | null>(null); overRef.current = over;
  const swallow = useRef(false);
  const opts = useMemo(() => (filterBy ? [...new Set((all ?? []).map(i => str(i.f[filterBy])).filter(Boolean))].sort() : []), [all, filterBy]);
  const cards = (all ?? []).filter(i => !filter || str(i.f[filterBy!]) === filter);
  const colOf = (it: Item) => (columns.includes(str(it.f.status)) ? str(it.f.status) : columns[0]);
  const move = (it: Item, d: number) => { const i = columns.indexOf(colOf(it)) + d; if (i >= 0 && i < columns.length) updateItem(it.id, { status: columns[i] }); };

  // Browsers decide at touchstart whether a touch may scroll, so the board always listens (and only blocks the
  // scroll while a card is held); a listener added once the card is lifted comes too late, and the drag is cancelled.
  const boardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = boardRef.current; if (!el) return;
    const hold = (e: TouchEvent) => { if (liftRef.current) e.preventDefault(); };
    el.addEventListener("touchmove", hold, { passive: false });
    return () => el.removeEventListener("touchmove", hold);
  }, []);
  // While a card is lifted: it follows the pointer, the column under it lights up, and the page doesn't scroll.
  useEffect(() => {
    if (!lift) return;
    const colAt = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest(".k-col") as HTMLElement | null)?.dataset.col ?? null;
    const mv = (e: PointerEvent) => { const l = liftRef.current; if (!l) return; setLift({ ...l, x: e.clientX, y: e.clientY }); setOver(colAt(e.clientX, e.clientY)); };
    const up = () => {
      const l = liftRef.current, col = overRef.current;
      if (l && col) { const it = (all ?? []).find(i => i.id === l.id); if (it && colOf(it) !== col) updateItem(l.id, { status: col }); }
      setLift(null); setOver(null);
    };
    const noScroll = (e: TouchEvent) => e.preventDefault();
    addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up);
    document.addEventListener("touchmove", noScroll, { passive: false });
    return () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); document.removeEventListener("touchmove", noScroll); };
  }, [!!lift]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Press on a card: a mouse or pen lifts it once it moves; a finger lifts it after a short hold (so swipes still scroll). */
  const press = (e: React.PointerEvent<HTMLDivElement>, it: Item) => {
    if (e.button !== 0 || open === it.id || (e.target as Element).closest("button:not(.k-card-t), a, input, select, textarea")) return; // the title opens the card on a tap, and drags it too
    const card = e.currentTarget, r = card.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, touch = e.pointerType === "touch";
    let timer = 0, done = false;
    const go = (x: number, y: number) => {
      if (done) return; done = true; clear(); swallow.current = true;
      setLift({ id: it.id, title: title(it), x, y, dx: x0 - r.left, dy: y0 - r.top, w: r.width }); setOver(colOf(it));
      try { navigator.vibrate?.(12); } catch { /* not on every device */ }
    };
    const mv = (ev: PointerEvent) => {
      const far = Math.hypot(ev.clientX - x0, ev.clientY - y0);
      if (touch) { if (far > 8) clear(); } else if (far > 6) go(ev.clientX, ev.clientY);
    };
    const clear = () => { clearTimeout(timer); removeEventListener("pointermove", mv); removeEventListener("pointerup", clear); removeEventListener("pointercancel", clear); };
    if (touch) timer = window.setTimeout(() => go(x0, y0), 260);
    addEventListener("pointermove", mv); addEventListener("pointerup", clear); addEventListener("pointercancel", clear);
  };

  return (
    <div className="k-board-wrap">
      {(!noAdd || (filterBy && opts.length > 0)) && <div className="k-board-bar">
        {noAdd || adding ? null : <button className="k-add" onClick={() => setAdding(true)}>+ {add}</button>}
        {filterBy && opts.length > 0 && (
          <label className="k-filter">{fields.find(f => f.key === filterBy)?.label ?? filterBy}
            <select value={filter} onChange={e => setFilter(e.target.value)}><option value="">All</option>{opts.map(o => <option key={o}>{o}</option>)}</select>
          </label>
        )}
      </div>}
      {adding && <Form fields={fields} onCancel={() => setAdding(false)} submit={add}
        onSubmit={async v => { await addItem(tracker, kind, { status: columns[0], ...v }); setAdding(false); }} />}
      <div ref={boardRef} className={"k-board" + (lift ? " lifting" : "")} style={{ ["--cols" as string]: columns.length }}
        onClickCapture={e => { if (swallow.current) { swallow.current = false; e.stopPropagation(); e.preventDefault(); } }}>
        {columns.map(col => {
          const here = cards.filter(c => colOf(c) === col);
          return (
            <div key={col} data-col={col} className={"k-col" + (over === col && lift ? " over" : "")}>
              <h4>{col}<span>{here.length}</span></h4>
              {here.map(it => (
                <div key={it.id} className={"k-card" + (lift?.id === it.id ? " lifted" : "")} onPointerDown={e => press(e, it)}>
                  {open === it.id ? (
                    <Form fields={fields} initial={it.f} submit="Save" reset={false} onCancel={() => setOpen(null)}
                      onSubmit={async v => { await updateItem(it.id, v); setOpen(null); }} />
                  ) : <>
                    <button className="k-card-t" onClick={() => setOpen(it.id)}>{title(it)}</button>
                    {meta && <div className="k-card-m">{meta(it)}</div>}
                    <div className="k-card-a">
                      <button className="k-arrow" aria-label="Move left" disabled={col === columns[0]} onClick={() => move(it, -1)}>‹</button>
                      <button className="k-arrow" aria-label="Move right" disabled={col === columns[columns.length - 1]} onClick={() => move(it, 1)}>›</button>
                      {actions?.(it)}
                      <DeleteButton onDelete={() => removeItem(it.id)} label="×" />
                    </div>
                  </>}
                </div>
              ))}
              {!here.length && <p className="k-col-empty">{lift ? "Drop here" : "Nothing here"}</p>}
            </div>
          );
        })}
      </div>
      {lift && <div className="k-card k-ghost" aria-hidden="true" style={{ left: lift.x - lift.dx, top: lift.y - lift.dy, width: lift.w }}><span className="k-card-t">{lift.title}</span></div>}
    </div>
  );
}

// ---------- calendar ----------
const WD = ["M", "T", "W", "T", "F", "S", "S"];
export const monthStart = (s: string) => s.slice(0, 7) + "-01";
export const addMonths = (s: string, n: number) => { const d = fromYmd(monthStart(s)); d.setMonth(d.getMonth() + n); return ymd(d); };
export const monthLabel = (s: string) => fromYmd(s).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

/** A month of days. `paint` colours a day (or leaves it blank); tap a day to pick it. */
export function MonthGrid({ month, setMonth, paint, selected, onPick, label }: {
  month: string; setMonth: (m: string) => void; paint: (d: string) => string | null; selected?: string; onPick?: (d: string) => void; label?: (d: string) => string;
}) {
  const first = fromYmd(monthStart(month)), lead = (first.getDay() + 6) % 7;
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const today = todayStr();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => addDays(monthStart(month), i))];
  return (
    <div className="k-month">
      <div className="k-month-h">
        <button className="k-arrow" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>‹</button>
        <b>{monthLabel(month)}</b>
        <button className="k-arrow" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>›</button>
      </div>
      <div className="k-grid">
        {WD.map((w, i) => <span key={i} className="k-wd">{w}</span>)}
        {cells.map((d, i) => d ? (
          <button key={d} className={"k-day" + (d === selected ? " sel" : "") + (d === today ? " today" : "") + (d > today ? " future" : "")}
            style={{ background: paint(d) ?? undefined }} onClick={() => onPick?.(d)} aria-label={label?.(d) ?? d}>{Number(d.slice(8))}</button>
        ) : <span key={i} />)}
      </div>
    </div>
  );
}

// ---------- jar ----------
/** Pull something at random from a list. */
export function Jar({ items, render, label = "Pull one out", empty }: { items: Item[]; render: (it: Item) => React.ReactNode; label?: string; empty: string }) {
  const [pick, setPick] = useState<string | null>(null);
  const it = items.find(i => i.id === pick);
  return (
    <div className="k-jar">
      <div className="k-jar-glass">{it ? render(it) : items.length ? <span className="k-jar-q" aria-hidden="true">?</span> : <span className="k-empty">{empty}</span>}</div>
      <button className="k-btn" disabled={!items.length} onClick={() => { const pool = items.length > 1 ? items.filter(i => i.id !== pick) : items; setPick(pool[Math.floor(Math.random() * pool.length)]?.id ?? null); }}>{label}</button>
    </div>
  );
}

// ---------- small helpers ----------
/** On phones (one side at a time), show the left or right page. Does nothing on wider screens. */
export function useShowSide() {
  const [, set] = useShared<null | "left" | "right">("diary:side", null);
  return set;
}

/** The day a page is looking at, shared between its left and right side. */
export function useDay(key: string) { return useShared(`day:${key}`, todayStr()); }
export function DayNav({ day, setDay }: { day: string; setDay: (d: string) => void }) {
  const t = todayStr();
  return (
    <div className="k-daynav">
      <button className="k-arrow" aria-label="Previous day" onClick={() => setDay(addDays(day, -1))}>‹</button>
      <b>{day === t ? "Today" : fromYmd(day).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</b>
      <button className="k-arrow" aria-label="Next day" disabled={day >= t} onClick={() => setDay(addDays(day, 1))}>›</button>
    </div>
  );
}
export const prettyDay = (d?: string) => (d ? fromYmd(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: d.slice(0, 4) === todayStr().slice(0, 4) ? undefined : "numeric" }) : "");
export const daysUntil = (d: string) => Math.round((fromYmd(d).getTime() - fromYmd(todayStr()).getTime()) / 864e5);
export const dueText = (d: string) => { const n = daysUntil(d); return n === 0 ? "due today" : n === 1 ? "due tomorrow" : n < 0 ? `${-n} day${n === -1 ? "" : "s"} late` : `in ${n} days`; };
export const Tag = ({ children, tone }: { children: React.ReactNode; tone?: "warn" | "good" | "soft" }) => <span className={"k-tag" + (tone ? " " + tone : "")}>{children}</span>;

/**
 * Streaks: consecutive days in `days`, ending today (or yesterday, if today isn't done yet), and the longest run.
 * Days in `skip` (period days, for prayer) don't count, but they don't break a run either.
 */
export function streaks(days: Set<string>, skip: Set<string> = new Set()) {
  const t = todayStr();
  let cur = 0, d = days.has(t) || skip.has(t) ? t : addDays(t, -1);
  while (days.has(d) || skip.has(d)) { if (days.has(d)) cur++; d = addDays(d, -1); }
  const sorted = [...new Set([...days, ...skip])].sort(); let best = 0, run = 0, prev = "";
  for (const s of sorted) {
    if (!(prev && addDays(prev, 1) === s)) run = 0;
    if (days.has(s)) run++;
    best = Math.max(best, run); prev = s;
  }
  return { cur, best };
}

/** Copy text, falling back to selecting it. */
export async function copyText(text: string, el?: HTMLElement | null) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch { if (el) { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s?.removeAllRanges(); s?.addRange(r); } return false; }
}

/** A small Copy button that says "Copied" for a moment. */
export function CopyButton({ text, label = "Copy", what }: { text: string; label?: string; what?: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(false), 1600); return () => clearTimeout(t); }, [done]);
  return <button type="button" className={"k-copy" + (done ? " done" : "")} aria-label={what ? `Copy ${what}` : undefined}
    onClick={async () => { if (await copyText(text)) setDone(true); }}>{done ? "Copied ✓" : label}</button>;
}

/** Today's prompt on a tracker page (the same one its pill shows), with a way to keep it. */
export function TodayBox({ label, text, keep, kept = "Saved ✓" }: { label: string; text: string; keep?: { label: string; run: () => unknown } ; kept?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="k-today">
      <small>{label}</small>
      <b>{text}</b>
      {keep && <button className="k-btn sm" disabled={done} onClick={async () => { await keep.run(); setDone(true); }}>{done ? kept : keep.label}</button>}
    </div>
  );
}

