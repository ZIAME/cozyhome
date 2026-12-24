"use client";
/**
 * Drawing on a page with an Apple Pencil, a stylus, or (with Draw on) a finger or mouse.
 * A pen always draws; fingers keep doing what they do (move things, turn pages) unless Draw is on.
 * Strokes are stored in thousandths of the page's width (x and y alike), so a drawing keeps its shape
 * on any screen size, and syncs like everything else.
 */
import { useEffect, useRef, useState } from "react";

export type Stroke = { c: string; w: number; p: number[]; t?: number };
export const INK_COLOURS = ["#3A2316", "#D2692A", "#E9A23B", "#6E7A2A", "#5B87A6", "#A0457A", "#FFF6E8"];
export const INK_SIZES = [{ w: 3, label: "Fine" }, { w: 6, label: "Medium" }, { w: 12, label: "Thick" }];

/** A stroke's path, smoothed through the midpoints of its points. */
export function pathOf(p: number[]) {
  if (p.length < 2) return "";
  if (p.length === 2) return `M${p[0]} ${p[1]}l0.1 0`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length - 2; i += 2) d += `Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
  return d + `L${p[p.length - 2]} ${p[p.length - 1]}`;
}
/** How far down the page a drawing reaches, in % of the page's width. */
export const inkBottom = (strokes: Stroke[] | undefined) =>
  Math.max(0, ...(strokes ?? []).map(s => Math.max(0, ...s.p.filter((_, i) => i % 2 === 1)) + s.w)) / 10;

/** Saves strokes one after another, so quick strokes never overwrite each other. */
export function chain() {
  let last: Promise<unknown> = Promise.resolve();
  return (fn: () => Promise<unknown>) => { last = last.then(fn, fn); return last; };
}

export const strokesOf = (v: unknown): Stroke[] => (Array.isArray(v) ? (v as Stroke[]).filter(s => s && Array.isArray(s.p)) : []);

/**
 * The drawing over its parent element (which must be positioned). It listens on the parent, so a pen can draw
 * over text and photos while fingers still reach them.
 */
export function InkLayer({ strokes, onStroke, on = false, colour = INK_COLOURS[0], size = INK_SIZES[1].w, readOnly }: {
  strokes: Stroke[]; onStroke?: (s: Stroke) => void; on?: boolean; colour?: string; size?: number; readOnly?: boolean;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const live = useRef<SVGPathElement>(null);
  const [k, setK] = useState(0); // px per unit
  const opts = useRef({ on, colour, size, onStroke }); opts.current = { on, colour, size, onStroke };

  // keep the drawing's scale in step with the page's width
  useEffect(() => {
    const host = svg.current?.parentElement; if (!host) return;
    const fit = () => setK(host.clientWidth / 1000);
    fit();
    if (typeof ResizeObserver === "undefined") { addEventListener("resize", fit); return () => removeEventListener("resize", fit); }
    const ro = new ResizeObserver(fit); ro.observe(host); return () => ro.disconnect();
  }, []);

  useEffect(() => { svg.current?.parentElement?.classList.toggle("inking", on && !readOnly); }, [on, readOnly]);
  useEffect(() => {
    const host = svg.current?.parentElement; if (!host || readOnly) return;
    let pts: number[] | null = null, id = -1, box: DOMRect | null = null;
    const at = (e: PointerEvent) => {
      const u = 1000 / box!.width;
      return [Math.round((e.clientX - box!.left) * u * 10) / 10, Math.round((e.clientY - box!.top) * u * 10) / 10];
    };
    const paint = () => { if (live.current && pts) { live.current.setAttribute("d", pathOf(pts)); live.current.setAttribute("stroke", opts.current.colour); live.current.setAttribute("stroke-width", String(opts.current.size)); } };
    const down = (e: PointerEvent) => {
      if (e.button > 0 || !(e.pointerType === "pen" || opts.current.on)) return;
      e.preventDefault(); e.stopPropagation();
      box = host.getBoundingClientRect(); id = e.pointerId; pts = at(e);
      try { host.setPointerCapture(e.pointerId); } catch { /* not needed everywhere */ }
      paint();
    };
    const move = (e: PointerEvent) => {
      if (!pts || e.pointerId !== id) return;
      e.preventDefault();
      const list = (e as PointerEvent & { getCoalescedEvents?: () => PointerEvent[] }).getCoalescedEvents?.() ?? [e];
      for (const ev of list.length ? list : [e]) {
        const [x, y] = at(ev), lx = pts[pts.length - 2], ly = pts[pts.length - 1];
        if (Math.hypot(x - lx, y - ly) >= 1.5) pts.push(x, y);
      }
      paint();
    };
    const up = (e: PointerEvent) => {
      if (!pts || e.pointerId !== id) return;
      const p = pts; pts = null; id = -1;
      if (live.current) live.current.setAttribute("d", "");
      opts.current.onStroke?.({ c: opts.current.colour, w: opts.current.size, p, t: Date.now() });
    };
    // a pen near the screen shouldn't start text selection or Safari's handwriting-to-text
    const touch = (e: TouchEvent) => { if (opts.current.on || [...e.touches].some(t => (t as Touch & { touchType?: string }).touchType === "stylus")) e.preventDefault(); };
    host.addEventListener("pointerdown", down, true);
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerup", up); host.addEventListener("pointercancel", up);
    host.addEventListener("touchstart", touch, { passive: false });
    return () => {
      host.removeEventListener("pointerdown", down, true);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerup", up); host.removeEventListener("pointercancel", up);
      host.removeEventListener("touchstart", touch);
    };
  }, [readOnly]);

  return (
    <svg ref={svg} className={"ink-layer" + (on ? " on" : "")} aria-hidden="true">
      <g transform={`scale(${k})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
        {strokes.map((s, i) => <path key={i} d={pathOf(s.p)} stroke={s.c} strokeWidth={s.w} />)}
        <path ref={live} d="" />
      </g>
    </svg>
  );
}

/** Colour, size, undo and clear, for when Draw is on. */
export function InkBar({ colour, setColour, size, setSize, onUndo, onClear, canUndo, onDone }: {
  colour: string; setColour: (c: string) => void; size: number; setSize: (w: number) => void;
  onUndo: () => void; onClear: () => void; canUndo: boolean; onDone: () => void;
}) {
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 3000); return () => clearTimeout(t); }, [sure]);
  return (
    <div className="ink-bar" role="toolbar" aria-label="Drawing" onPointerDown={e => e.stopPropagation()}>
      <span className="ink-sw" role="radiogroup" aria-label="Pen colour">
        {INK_COLOURS.map(c => <button key={c} type="button" role="radio" aria-checked={colour === c} aria-label={c} className={colour === c ? "on" : ""} style={{ background: c }} onClick={() => setColour(c)} />)}
      </span>
      <span className="ink-sz" role="radiogroup" aria-label="Pen size">
        {INK_SIZES.map(s => <button key={s.w} type="button" role="radio" aria-checked={size === s.w} aria-label={s.label} title={s.label} className={size === s.w ? "on" : ""} onClick={() => setSize(s.w)}><i style={{ width: 4 + s.w * 0.9, height: 4 + s.w * 0.9 }} /></button>)}
      </span>
      <button type="button" className="ink-b" disabled={!canUndo} onClick={onUndo}>Undo</button>
      <button type="button" className={"ink-b" + (sure ? " sure" : "")} disabled={!canUndo} onClick={() => { if (sure) { setSure(false); onClear(); } else setSure(true); }}>{sure ? "Tap again to clear" : "Clear"}</button>
      <button type="button" className="ink-b done" onClick={onDone}>Done</button>
    </div>
  );
}
