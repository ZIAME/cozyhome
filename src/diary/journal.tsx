"use client";
/**
 * The journal page: a sheet of ruled paper. Words are rich text (a small style bar: title, heading, bold,
 * italic, underline, strike, list, highlighter, ink colour) and save themselves as you write. Photos are
 * their own records (journal/photo, one per image, for that day) that sit on top of the page: drag to move,
 * the corner to resize, the top dot to turn. Their place is kept in units of the page's width, so the
 * page looks the same on a phone and a laptop.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Item } from "@/lib/db";
import { addItem, num, removeItem, str, updateItem, useDayItem } from "@/lib/items";
import { cleanHtml, textToHtml } from "@/lib/richtext";
import { DeleteButton } from "./kit";
import { MOODS, Photo } from "./mind";
import { PhotoError, preparePhoto } from "@/lib/photo";
import { useMedia } from "@/hooks/useMedia";
import { InkBar, InkLayer, INK_COLOURS, INK_SIZES, chain, inkBottom, strokesOf, type Stroke } from "./ink";

const saveInk = chain();

type Pos = { x: number; y: number; w: number; rot: number; z: number; a: number };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const posOf = (it: Item): Pos => ({ x: num(it.f.x), y: num(it.f.y), w: num(it.f.w) || 40, rot: num(it.f.rot), z: num(it.f.z), a: num(it.f.a) || 0.75 });

export function useDayPhotos(day: string) {
  return useLiveQuery(async () => (await db.items.where("[tracker+kind+date]").equals(["journal", "photo", day]).toArray()).sort((a, b) => num(a.f.z) - num(b.f.z)), [day]);
}

/** Photos spread over the page. Read-only unless `edit`. */
function PhotoLayer({ photos, edit, sel, setSel, page = 0, pageH = 0 }: { photos: Item[]; edit?: boolean; sel?: string | null; setSel?: (id: string | null) => void; page?: number; pageH?: number }) {
  const [live, setLive] = useState<{ id: string; p: Partial<Pos> } | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => { setLive(null); }, [photos]);
  const top = Math.max(0, ...photos.map(p => num(p.f.z)));

  const drag = (ev: React.PointerEvent, it: Item, kind: "move" | "size" | "turn") => {
    if (!edit || !layer.current) return;
    ev.stopPropagation(); ev.preventDefault();
    setSel?.(it.id);
    const W = layer.current.getBoundingClientRect().width / 100; // px per unit
    const p0 = posOf(it), sx = ev.clientX, sy = ev.clientY;
    const box = (ev.currentTarget as HTMLElement).closest(".j-ph")!.getBoundingClientRect();
    const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
    let patch: Partial<Pos> = p0.z < top ? { z: top + 1 } : {};
    const move = (e: PointerEvent) => {
      const dx = (e.clientX - sx) / W, dy = (e.clientY - sy) / W;
      // a photo stays on the page it's on (units: % of the page's width)
      const lo = pageH ? (page * pageH) / W : 0, hi = pageH ? ((page + 1) * pageH) / W - p0.w * p0.a - 4 : Infinity;
      if (kind === "move") patch = { ...patch, x: clamp(p0.x + dx, -p0.w / 3, 100 - (p0.w * 2) / 3), y: clamp(p0.y + dy, lo, Math.max(lo, hi)) };
      else if (kind === "size") patch = { ...patch, w: clamp(p0.w + dx, 12, 100) };
      else patch = { ...patch, rot: Math.round(Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI + 90) };
      setLive({ id: it.id, p: patch });
    };
    const up = () => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", up);
      if (Object.keys(patch).length) updateItem(it.id, patch); else setLive(null);
    };
    addEventListener("pointermove", move); addEventListener("pointerup", up);
  };

  return (
    <div className="j-photos" ref={layer} aria-label="Photos on this page">
      {photos.map(it => {
        const p = { ...posOf(it), ...(live?.id === it.id ? live.p : {}) };
        return (
          <figure key={it.id} className={"j-ph" + (sel === it.id ? " sel" : "")} onPointerDown={e => drag(e, it, "move")}
            style={{ left: `${p.x}cqw`, top: `${p.y}cqw`, width: `${p.w}cqw`, zIndex: 2 + p.z, transform: `rotate(${p.rot}deg)` }}>
            <span className="j-tape" aria-hidden="true" />
            <Photo blob={it.blob} id={it.id} alt="Photo on this journal page" />
            {edit && sel === it.id && <>
              <span className="j-h turn" title="Turn" onPointerDown={e => drag(e, it, "turn")} />
              <span className="j-h size" title="Resize" onPointerDown={e => drag(e, it, "size")} />
              <button className="j-ph-x" aria-label="Remove this photo" onPointerDown={e => e.stopPropagation()} onClick={() => { removeItem(it.id); setSel?.(null); }}>✕</button>
            </>}
          </figure>
        );
      })}
    </div>
  );
}

/** Space under the words so photos placed low on the page still fit. */
const bottomOf = (photos: Item[]) => Math.max(0, ...photos.map(it => { const p = posOf(it); return p.y + p.w * p.a + 4; }));

// ---------- pages ----------
export const LH = 30; // one ruled line
/** How tall one page of the entry is: as many ruled lines as fit in the diary page, below the sheet's top. */
function usePageH(sheet: React.RefObject<HTMLElement | null>, reserve: number, again?: unknown) {
  const [h, setH] = useState(LH * 10);
  useEffect(() => {
    const el = sheet.current; if (!el) return;
    const pin = el.closest(".pin") as HTMLElement | null;
    const measure = () => {
      if (!pin) return;
      const top = el.getBoundingClientRect().top - pin.getBoundingClientRect().top + pin.scrollTop;
      const lines = Math.floor((pin.clientHeight - top - reserve) / LH);
      setH(LH * clamp(lines, 6, 24));
    };
    measure();
    return watchSize(pin, measure);
  }, [sheet, reserve, again]);
  return h;
}
/** Calls `fn` when `el` changes size (falls back to window resizes on browsers without ResizeObserver). */
function watchSize(el: Element | null | undefined, fn: () => void) {
  if (typeof ResizeObserver === "undefined") { addEventListener("resize", fn); return () => removeEventListener("resize", fn); }
  const ro = new ResizeObserver(fn); if (el) ro.observe(el);
  return () => ro.disconnect();
}
/** Counts the pages the words and photos fill (the editor stretches to the page, so measure the words themselves). */
function usePageCount(inner: React.RefObject<HTMLElement | null>, ed: React.RefObject<HTMLElement | null>, photoUnits: number, pageH: number) {
  const [n, setN] = useState(1);
  const recount = useCallback(() => {
    const el = inner.current, words = ed.current; if (!el || !words) return;
    const box = el.getBoundingClientRect();
    const r = document.createRange(); r.selectNodeContents(words);
    const textBottom = words.textContent ? r.getBoundingClientRect().bottom - box.top : 0;
    const bottom = Math.max(textBottom, (photoUnits * box.width) / 100);
    setN(Math.max(1, Math.ceil((bottom - 2) / pageH)));
  }, [inner, ed, photoUnits, pageH]);
  useEffect(() => {
    recount();
    return watchSize(inner.current, recount);
  }, [recount, inner]);
  return [n, recount] as const;
}
/** A quick page turn (none with reduced motion). */
export function turnPage(el: HTMLElement | null, dir: 1 | -1) {
  if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  el.style.transformOrigin = dir > 0 ? "left center" : "right center";
  el.animate([{ transform: `perspective(1400px) rotateY(${dir > 0 ? -24 : 24}deg)`, opacity: 0.3 }, { transform: "none", opacity: 1 }], { duration: 420, easing: "cubic-bezier(.2,.7,.2,1)" });
}
/** "Page 1 of 2" with arrows. */
export function Pager({ label, prev, next, canPrev, canNext, prevLabel = "Previous page", nextLabel = "Next page" }: { label: React.ReactNode; prev: () => void; next: () => void; canPrev: boolean; canNext: boolean; prevLabel?: string; nextLabel?: string }) {
  return (
    <nav className="j-pager" aria-label="Entry pages">
      <button type="button" className="k-arrow" aria-label={prevLabel} title={prevLabel} disabled={!canPrev} onMouseDown={e => e.preventDefault()} onClick={prev}>‹</button>
      <span>{label}</span>
      <button type="button" className="k-arrow" aria-label={nextLabel} title={nextLabel} disabled={!canNext} onMouseDown={e => e.preventDefault()} onClick={next}>›</button>
    </nav>
  );
}

/** A saved entry, read-only, a page at a time (the calendar). */
export function EntrySheet({ it, page, setPages }: { it: Item; page: number; setPages: (n: number) => void }) {
  const photos = useDayPhotos(it.date ?? "") ?? [];
  const html = useMemo(() => cleanHtml(str(it.f.html) || textToHtml(str(it.f.text))), [it.f.html, it.f.text]);
  const sheet = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null), words = useRef<HTMLDivElement>(null);
  const pageH = usePageH(sheet, 70);
  const ink = strokesOf(it.f.ink);
  const [pages, recount] = usePageCount(inner, words, Math.max(bottomOf(photos), inkBottom(ink)), pageH);
  useEffect(() => { recount(); }, [html, recount]);
  useEffect(() => { setPages(pages); }, [pages, setPages]);
  useEffect(() => { if (sheet.current) sheet.current.scrollTop = page * pageH; }, [page, pageH, pages]);
  return (
    <div className="j-sheet" ref={sheet} style={{ height: pageH }}>
      <div className="j-inner" ref={inner} style={{ minHeight: pages * pageH }}>
        {it.f.prompt ? <p className="j-prompt">{str(it.f.prompt)}</p> : null}
        <div className="j-ed ink read" ref={words} dangerouslySetInnerHTML={{ __html: html }} />
        {it.blob && <Photo blob={it.blob} alt="Photo for this day" />}
        <PhotoLayer photos={photos} />
        {ink.length > 0 && <InkLayer strokes={ink} readOnly />}
      </div>
    </div>
  );
}

// ---------- the style bar ----------
const HL = "#F8E08E";
/** Is the selection inside highlighted words? (so the highlighter can take it off again) */
function highlighted() {
  const s = getSelection(); let n: Node | null | undefined = s?.anchorNode;
  while (n && !(n instanceof HTMLElement && n.isContentEditable && !n.parentElement?.isContentEditable)) {
    if (n instanceof HTMLElement && n.style.backgroundColor.replace(/\s/g, "") === "rgb(248,224,142)") return true;
    n = n.parentNode;
  }
  return false;
}
const INK = [{ c: "#2E3A5E", n: "Blue ink" }, { c: "#3A2316", n: "Brown ink" }, { c: "#B5521C", n: "Ember ink" }, { c: "#6E7A2A", n: "Olive ink" }, { c: "#A0457A", n: "Plum ink" }];
type Cmd = { label: React.ReactNode; title: string; run: () => void; on?: () => boolean };
function StyleBar({ onChange, onPhotos }: { onChange: () => void; onPhotos: (files: File[]) => void }) {
  const [, tick] = useState(0);
  const [inks, setInks] = useState(false);
  useEffect(() => { const f = () => tick(n => n + 1); document.addEventListener("selectionchange", f); return () => document.removeEventListener("selectionchange", f); }, []);
  const ex = (c: string, v?: string) => { document.execCommand("styleWithCSS", false, String(c === "foreColor" || c === "hiliteColor")); document.execCommand(c, false, v); onChange(); };
  const block = () => { try { return String(document.queryCommandValue("formatBlock")).toLowerCase(); } catch { return ""; } };
  const st = (c: string) => { try { return document.queryCommandState(c); } catch { return false; } };
  const cmds: (Cmd | "|")[] = [
    { label: <b className="sz1">Aa</b>, title: "Title", run: () => ex("formatBlock", block() === "h2" ? "div" : "h2"), on: () => block() === "h2" },
    { label: <b className="sz2">Aa</b>, title: "Heading", run: () => ex("formatBlock", block() === "h3" ? "div" : "h3"), on: () => block() === "h3" },
    { label: <span className="sz3">Aa</span>, title: "Normal text", run: () => ex("formatBlock", "div"), on: () => !["h2", "h3"].includes(block()) },
    "|",
    { label: <b>B</b>, title: "Bold", run: () => ex("bold"), on: () => st("bold") },
    { label: <i>I</i>, title: "Italic", run: () => ex("italic"), on: () => st("italic") },
    { label: <u>U</u>, title: "Underline", run: () => ex("underline"), on: () => st("underline") },
    { label: <s>S</s>, title: "Strikethrough", run: () => ex("strikeThrough"), on: () => st("strikeThrough") },
    "|",
    { label: "•", title: "List", run: () => ex("insertUnorderedList"), on: () => st("insertUnorderedList") },
    { label: <span className="hl">ab</span>, title: "Highlight", run: () => ex("hiliteColor", highlighted() ? "transparent" : HL), on: highlighted },
  ];
  return (
    <div className="j-bar" role="toolbar" aria-label="Text style">
      {cmds.map((c, i) => c === "|" ? <i key={i} className="j-sep" aria-hidden="true" /> :
        <button key={i} type="button" title={c.title} aria-label={c.title} aria-pressed={c.on?.() ?? undefined} className={c.on?.() ? "on" : ""}
          onMouseDown={e => e.preventDefault()} onClick={c.run}>{c.label}</button>)}
      <span className="j-inks">
        <button type="button" title="Ink colour" aria-label="Ink colour" aria-expanded={inks} onMouseDown={e => e.preventDefault()} onClick={() => setInks(v => !v)}><span className="ink-dot" /></button>
        {inks && <span className="j-ink-pop">{INK.map(k => <button key={k.c} type="button" aria-label={k.n} title={k.n} style={{ background: k.c }} onMouseDown={e => e.preventDefault()} onClick={() => { ex("foreColor", k.c); setInks(false); }} />)}</span>}
      </span>
      <label className="j-add" title="Add photos">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3l2-2.5h6L17 7h3v12H4z" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" /><circle cx="12" cy="13" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.9" /></svg>
        <span>Photos</span>
        <input type="file" accept="image/*" multiple hidden onChange={e => { const f = Array.from(e.target.files ?? []); e.target.value = ""; if (f.length) onPhotos(f); }} />
      </label>
    </div>
  );
}

// ---------- the editable page ----------
export function JournalSheet({ day }: { day: string }) {
  const entry = useDayItem("journal", "entry", day);
  const photos = useDayPhotos(day);
  const ed = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [state, setState] = useState<"" | "saving" | "saved">("");
  const [empty, setEmpty] = useState(true);
  const [tags, setTags] = useState("");
  const loaded = useRef<string | null>(null);
  const dirty = useRef(false), timer = useRef<number | undefined>(undefined);
  const entryRef = useRef(entry); entryRef.current = entry;
  const making = useRef<Promise<string> | null>(null);
  const latest = useRef({ html: "", text: "" });
  const stack = useRef<HTMLDivElement>(null);
  const [tools, setToolsRaw] = useState(() => { try { return localStorage.getItem("journal:tools") !== "closed"; } catch { return true; } });
  const setTools = (v: boolean) => { setToolsRaw(v); try { localStorage.setItem("journal:tools", v ? "open" : "closed"); } catch { /* fine */ } };
  const pageH = usePageH(sheet, 74, tools);
  // Touch screens: the page is for reading and swiping until you tap Write, so a stray tap doesn't bring up the
  // keyboard (which covers most of the screen). Done puts the keyboard away. With a mouse you can type anywhere.
  const touch = useMedia("(pointer:coarse)");
  const [writing, setWriting] = useState(false);
  const editable = !touch || writing;
  const startWriting = () => {
    setWriting(true);
    requestAnimationFrame(() => {
      const el = ed.current; if (!el) return;
      el.focus();
      const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
      const s = getSelection(); s?.removeAllRanges(); s?.addRange(r);
    });
  };
  const stopWriting = () => { ed.current?.blur(); setWriting(false); };
  const inkTo = (fn: (s: Stroke[]) => Stroke[]) => saveInk(async () => {
    const id = await ensure(); const cur = await db.items.get(id);
    await updateItem(id, { ink: fn(strokesOf(cur?.f.ink)) });
    requestAnimationFrame(recount);
  });
  const ink = strokesOf(entry?.f.ink);
  const [drawing, setDrawing] = useState(false);
  const [inkC, setInkC] = useState(INK_COLOURS[0]);
  const [inkW, setInkW] = useState(INK_SIZES[0].w);
  const [pages, recount] = usePageCount(stack, ed, Math.max(bottomOf(photos ?? []), inkBottom(ink)), pageH);
  const [page, setPageRaw] = useState(0);
  const turnbox = useRef<HTMLDivElement>(null);
  const pageRef = useRef(0); pageRef.current = page;
  const setPage = (n: number) => {
    if (n === pageRef.current) return;
    turnPage(turnbox.current, n > pageRef.current ? 1 : -1); setPageRaw(n); pageRef.current = n;
    if (sheet.current) sheet.current.scrollTop = n * pageH;
  };
  useEffect(() => { if (sheet.current) sheet.current.scrollTop = page * pageH; }, [page, pageH]);
  useEffect(() => { if (page > pages - 1) setPageRaw(pages - 1); }, [page, pages]);
  /** Go to the page the cursor is on (writing past the bottom of a page carries on to the next). */
  const follow = () => {
    const s = getSelection(), inner = stack.current;
    if (!s?.rangeCount || !inner || !ed.current?.contains(s.anchorNode)) return;
    const r = s.getRangeAt(0).cloneRange(); r.collapse(false);
    let rect: DOMRect | undefined = r.getClientRects()[0];
    if (!rect || (!rect.height && !rect.top)) { const n = s.anchorNode!; rect = (n.nodeType === 1 ? (n as Element) : n.parentElement!).getBoundingClientRect(); }
    const y = rect.top + rect.height / 2 - inner.getBoundingClientRect().top;
    setPage(Math.max(0, Math.floor(y / pageH)));
  };
  useEffect(() => {
    const f = () => { if (document.activeElement === ed.current) follow(); };
    document.addEventListener("selectionchange", f); return () => document.removeEventListener("selectionchange", f);
  });

  /** The id of today's entry, making it the first time something is written. */
  const ensure = async (): Promise<string> => {
    const e = entryRef.current;
    if (e) return e.id;
    if (!making.current) making.current = addItem("journal", "entry", {}, { date: day }).then(i => i.id);
    return making.current;
  };
  const flush = async () => {
    clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    const html = cleanHtml(latest.current.html), text = latest.current.text;
    if (!text && !entryRef.current) { setState(""); return; }
    await updateItem(await ensure(), { html, text });
    setState("saved");
  };
  const changed = () => {
    if (ed.current) latest.current = { html: ed.current.innerHTML, text: ed.current.innerText.trim() };
    dirty.current = true; setState("saving");
    requestAnimationFrame(() => { recount(); follow(); });
    setEmpty(!(ed.current?.innerText.trim()));
    clearTimeout(timer.current); timer.current = window.setTimeout(flush, 700);
  };

  // load the day's words once per day (not on every save, so typing is never interrupted)
  useEffect(() => {
    if (entry === undefined || loaded.current === day || !ed.current) return;
    loaded.current = day; making.current = null;
    const html = entry ? cleanHtml(str(entry.f.html) || textToHtml(str(entry.f.text))) : "";
    ed.current.innerHTML = html;
    setEmpty(!(ed.current.innerText.trim()));
    setTags(entry && Array.isArray(entry.f.tags) ? (entry.f.tags as string[]).join(", ") : "");
    latest.current = { html, text: ed.current.innerText.trim() };
    requestAnimationFrame(recount);
    setState(""); setSel(null); setPageRaw(0);
  }, [entry, day]); // eslint-disable-line react-hooks/exhaustive-deps
  // save before leaving the day or the page
  useEffect(() => () => { void flush(); }, [day]); // eslint-disable-line react-hooks/exhaustive-deps

  // an entry from before photos could be spread: turn its one photo into a photo on the page
  useEffect(() => {
    if (!entry?.blob) return;
    const blob = entry.blob;
    (async () => {
      let a = 0.75;
      try { const b = await createImageBitmap(blob); a = b.height / b.width; } catch { /* keep the guess */ }
      await addItem("journal", "photo", { x: 50, y: 14, w: 42, rot: 3, z: 1, a }, { date: day, blob });
      await updateItem(entry.id, {}, { blob: undefined });
    })();
  }, [entry, day]);

  const [photoErr, setPhotoErr] = useState("");
  useEffect(() => { if (!photoErr) return; const t = setTimeout(() => setPhotoErr(""), 9000); return () => clearTimeout(t); }, [photoErr]);
  const addPhotos = async (files: File[]) => {
    await ensure();
    const W = (sheet.current?.getBoundingClientRect().width || 400) / 100; // px per unit
    const top = (page * pageH) / W, seen = pageH / W; // this page, in units
    let z = Math.max(0, ...(photos ?? []).map(p => num(p.f.z)));
    setPhotoErr("");
    for (const f of files) {
      let got: { blob: Blob; a: number };
      try { got = await preparePhoto(f); } catch (e) { setPhotoErr(e instanceof PhotoError ? e.message : "That photo couldn't be opened."); continue; }
      const { blob, a } = got;
      const w = files.length > 2 ? 30 + Math.random() * 8 : 38 + Math.random() * 10;
      const x = Math.random() * (100 - w), y = top + 2 + Math.random() * Math.max(0, seen - w * a - 8);
      const it = await addItem("journal", "photo", { x, y, w, rot: Math.round(Math.random() * 12 - 6), z: ++z, a }, { date: day, blob });
      setSel(it.id);
    }
  };
  const setMood = async (v: number) => { await updateItem(await ensure(), { mood: entry && num(entry.f.mood) === v ? 0 : v }); };
  const saveTags = async () => {
    const list = tags.split(",").map(s => s.trim().replace(/^#/, "")).filter(Boolean);
    const had = entry && Array.isArray(entry.f.tags) ? (entry.f.tags as string[]).join(",") : "";
    if (list.join(",") === had) return;
    await updateItem(await ensure(), { tags: list });
  };

  // Delete removes the selected photo (when you're not typing)
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!sel || (e.target as HTMLElement).closest("input, textarea, [contenteditable='true']")) return;
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); removeItem(sel); setSel(null); }
      if (e.key === "Escape") { e.stopPropagation(); setSel(null); }
    };
    addEventListener("keydown", k, true); return () => removeEventListener("keydown", k, true);
  }, [sel]);

  const mood = entry ? num(entry.f.mood) : 0;
  const shownPrompt = str(entry?.f.prompt);
  const m = MOODS.find(x => x.v === mood);
  return (
    <div className="j-write">
      {tools ? <>
        <div className="j-moods" role="radiogroup" aria-label="How was today?">
          <small>Today felt</small>
          {MOODS.map(m => (
            <button key={m.v} role="radio" aria-checked={mood === m.v} title={m.label} className={"j-mood" + (mood === m.v ? " on" : "")} style={{ ["--mc" as string]: m.c }} onClick={() => setMood(m.v)}>
              <i aria-hidden="true" /><span>{m.label}</span>
            </button>
          ))}
          <button type="button" className="j-fold" onClick={() => setTools(false)} aria-expanded="true" title="Hide mood and text styles">Hide tools ▴</button>
        </div>
        <StyleBar onChange={changed} onPhotos={addPhotos} />
      </> : (
        <div className="j-mini">
          <button type="button" className="j-fold open" onClick={() => setTools(true)} aria-expanded="false" title="Show mood and text styles">
            {m ? <i className="j-mini-dot" style={{ background: m.c }} aria-hidden="true" /> : <i className="j-mini-dot none" aria-hidden="true" />}
            <span>{m ? m.label : "Mood"}</span><b>Aa</b><span>Styles ▾</span>
          </button>
        </div>
      )}
      {photoErr && <p className="j-err" role="alert">{photoErr}</p>}
      {drawing && <InkBar colour={inkC} setColour={setInkC} size={inkW} setSize={setInkW} canUndo={ink.length > 0}
        onUndo={() => inkTo(s => s.slice(0, -1))} onClear={() => inkTo(() => [])} onDone={() => setDrawing(false)} />}
      <div className="j-turnbox" ref={turnbox}>
      <div className="j-sheet" ref={sheet} style={{ height: pageH }} onPointerDown={() => setSel(null)}
        onScroll={e => { if (Math.abs(e.currentTarget.scrollTop - page * pageH) > 2) { if (document.activeElement === ed.current) follow(); else e.currentTarget.scrollTop = page * pageH; } }}>
        <div className="j-inner" ref={stack} style={{ minHeight: pages * pageH }}>
            {shownPrompt && <p className="j-prompt">{shownPrompt}{entry && <button type="button" className="j-prompt-x" aria-label="Take the prompt off this page" title="Take the prompt off" onClick={() => updateItem(entry.id, { prompt: "" })}>✕</button>}</p>}
            <div ref={ed} className={"j-ed ink" + (empty ? " empty" : "")} contentEditable={editable} suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Journal entry" aria-readonly={!editable}
              data-ph={editable ? "Write a little…" : "Tap Write to start"} onInput={changed} onBlur={() => { void flush(); if (touch) setWriting(false); }}
              onPaste={e => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); }} />
        <PhotoLayer photos={photos ?? []} edit sel={sel} setSel={setSel} page={page} pageH={pageH} />
        <InkLayer strokes={ink} on={drawing} colour={inkC} size={inkW} onStroke={s => { setSel(null); void inkTo(all => [...all, s]); }} />
        </div>
      </div>
      </div>
      {pages > 1 && <Pager label={`Page ${page + 1} of ${pages}`} canPrev={page > 0} canNext={page < pages - 1} prev={() => setPage(page - 1)} next={() => setPage(page + 1)} />}
      <div className="j-foot">
        {touch && (writing
          ? <button type="button" className="j-pen on" onMouseDown={e => e.preventDefault()} onClick={stopWriting}>Done ✓</button>
          : <button type="button" className="j-pen" onClick={() => { setDrawing(false); startWriting(); }}>✎ Write</button>)}
        <button type="button" className={"j-pen draw" + (drawing ? " on" : "")} aria-pressed={drawing}
          title="Draw with a finger or mouse (a pen or Apple Pencil always draws)"
          onMouseDown={e => e.preventDefault()} onClick={() => { if (!drawing) stopWriting(); setDrawing(!drawing); }}>{drawing ? "Done drawing" : "〰 Draw"}</button>
        <label className="j-tags"><span aria-hidden="true">#</span>
          <input value={tags} placeholder="tags, like family, work" aria-label="Tags, separated by commas" onChange={e => setTags(e.target.value)} onBlur={saveTags} onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
        </label>
        <em className={"r-saved " + state}>{state === "saving" ? "Saving…" : state === "saved" ? "Saved ✓" : ""}</em>
        {entry && <DeleteButton className="k-link danger j-del" label="Delete" onDelete={async () => {
          for (const p of photos ?? []) await removeItem(p.id);
          await removeItem(entry.id);
          loaded.current = null;
        }} />}
      </div>
    </div>
  );
}
