"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { SECTIONS } from "@/data/sections";
import { PAGES } from "@/pages-registry";
import { useMedia } from "@/hooks/useMedia";
import { useShared } from "@/lib/shared";
import { STICKERS } from "./Stickers";
import { HomeIcon } from "./Icons";
import { playFlip, playSlide } from "@/lib/sfx";

const TAB_COLORS = ["#F2B866", "#E58A4E", "#B7BE76", "#E8A091", "#D9B07C", "#F2D27A", "#C9A0B4", "#9CC3B8"];
const FLIP_MS = 850;

function Placeholder({ sec, i, side }: { sec: string; i: number; side: "left" | "right" }) {
  const S = SECTIONS[sec], tab = S.tabs[i];
  const d = new Date();
  if (side === "left") return (
    <>
      <div className="p-eye">{S.title} · {i + 1} of {S.tabs.length}</div>
      <h2 className="p-title">{tab.label}</h2><p className="p-desc">{tab.desc}</p>
      <div className="p-date"><b>{d.getDate()}</b><span>{d.toLocaleDateString("en-GB", { weekday: "long", month: "long" })}</span></div>
      <div className="p-sticker">{STICKERS[S.sticker]}</div>
    </>
  );
  return (
    <>
      <span className="washi" />
      <div className="slots">{tab.blocks.map(([t, sub], k) => <div className="slot" key={k}><i>{["✿", "❀", "✦"][k % 3]}</i><div>{t}{sub && <em>{sub}</em>}</div></div>)}</div>
      <div className="soon">being built</div>
    </>
  );
}

function PageSide({ sec, i, side }: { sec: string; i: number; side: "left" | "right" }) {
  const tab = SECTIONS[sec].tabs[i];
  const Real = PAGES[sec]?.[tab.id]?.[side];
  return Real ? <Real /> : <Placeholder sec={sec} i={i} side={side} />;
}

type Target = { sec: string; tab?: string } | null;

/** The diary every room opens into: a leather cover that swings open, tabs down the side, and pages that flip. */
export function Diary({ target, onClosed }: { target: Target; onClosed: () => void }) {
  const [sec, setSec] = useState<string | null>(null);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<"" | "show" | "open" | "opened">("");
  const [flip, setFlip] = useState<{ from: number; to: number; fromHalf: 0 | 1 } | null>(null);
  /** Phones show one side of the spread at a time: 0 = left page, 1 = right page. */
  const [half, setHalf] = useState<0 | 1>(0);
  const single = useMedia("(max-width:760px)");
  const busy = useRef(false);
  const tabsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!target) return;
    const S = SECTIONS[target.sec];
    setSec(target.sec); setHalf(0); setIdx(Math.max(0, S.tabs.findIndex(t => t.id === target.tab)));
    setPhase("show"); busy.current = true;
    const a = setTimeout(() => setPhase("open"), 300);
    const b = setTimeout(() => { setPhase("opened"); busy.current = false; tabsRef.current?.querySelector<HTMLButtonElement>(".tab.on")?.focus({ preventScroll: true }); }, 1350);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [target]);

  const close = useCallback(() => {
    if (busy.current) return; busy.current = true;
    setPhase("open");
    requestAnimationFrame(() => setPhase("show"));
    setTimeout(() => { setPhase(""); busy.current = false; setSec(null); onClosed(); }, 1000);
  }, [onClosed]);

  /** Turn to another tab. On phones it opens on its left page (or its right page when going back by swipe). */
  const goto = useCallback((i: number, toHalf: 0 | 1 = 0) => {
    if (busy.current || !sec || i === idx) return;
    busy.current = true; setFlip({ from: idx, to: i, fromHalf: half }); setIdx(i); setHalf(toHalf);
    playFlip();
    setTimeout(() => { setFlip(null); busy.current = false; }, FLIP_MS + 20);
  }, [sec, idx, half]);

  // on phones, a page can ask to show the other side (e.g. tapping a day in a calendar opens it on the left)
  const [showSide, setShowSide] = useShared<null | "left" | "right">("diary:side", null);
  useEffect(() => { if (!showSide) return; setHalf(showSide === "left" ? 0 : 1); setShowSide(null); }, [showSide, setShowSide]);

  // a page can ask the diary to turn to another tab (e.g. saving an image turns to the scrapbook)
  const [turnTo, setTurnTo] = useShared<string | null>("diary:goto", null);
  useEffect(() => {
    if (!turnTo || !sec) return;
    const i = SECTIONS[sec].tabs.findIndex(t => t.id === turnTo);
    setTurnTo(null);
    if (i >= 0) goto(i);
  }, [turnTo, sec, goto, setTurnTo]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && phase === "opened") close(); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [phase, close]);

  // ---- phones: the spread slides across like a real book on a desk ----
  // Both pages are always there; one is in view and the other waits just off screen on the binding. The book's
  // position (--sx, px) is moved by a damped spring, so it follows your finger, keeps your flick's speed, and
  // settles with a tiny give instead of stopping dead.
  const bookRef = useRef<HTMLDivElement>(null);
  const sx = useRef({ x: 0, v: 0, raf: 0, ready: false });
  const pw = () => (bookRef.current?.offsetWidth ?? 0) / 2;
  const setX = (x: number) => { sx.current.x = x; bookRef.current?.style.setProperty("--sx", `${x}px`); };
  const springTo = useCallback((target: number) => {
    const st = sx.current; cancelAnimationFrame(st.raf);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("calm")) { st.v = 0; setX(target); return; }
    bookRef.current?.classList.add("live");
    const k = 210, c = 25; // stiffness and damping (a little under critical, so it settles with a soft give)
    let last = performance.now();
    const step = (now: number) => {
      let dt = Math.min(0.05, (now - last) / 1000); last = now;
      while (dt > 0) { const h = Math.min(dt, 1 / 240); const acc = -k * (st.x - target) - c * st.v; st.v += acc * h; st.x += st.v * h; dt -= h; }
      setX(st.x);
      if (Math.abs(st.v) < 4 && Math.abs(st.x - target) < 0.4) { st.v = 0; setX(target); return; }
      st.raf = requestAnimationFrame(step);
    };
    st.raf = requestAnimationFrame(step);
  }, []);
  const targetOf = (h: 0 | 1) => (h ? -pw() / 2 : pw() / 2);
  // once the diary is open on a phone, the script takes over the book's position
  useEffect(() => {
    const el = bookRef.current; if (!el) return;
    if (!single || phase !== "opened") { sx.current.ready = false; el.classList.remove("live"); el.style.removeProperty("--sx"); cancelAnimationFrame(sx.current.raf); return; }
    if (!sx.current.ready) { sx.current.ready = true; el.classList.add("live"); setX(targetOf(half)); sx.current.v = 0; return; }
    springTo(targetOf(half));
  }, [half, single, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const toHalf = useCallback((h: 0 | 1, speed = 0.5) => {
    if (h === half) return;
    setHalf(h); playSlide(speed);
  }, [half]);

  const drag = useRef<{ x0: number; y0: number; start: number; on: boolean | null; t: number; lx: number; v: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    if (phase !== "opened" || (e.target as Element).closest(".k-board, input, textarea, select, .i-board, .sb-page, .sb-tools, .j-ph, [contenteditable='true'], .zoom-ctl, .inking") || (e.touches[0] as Touch & { touchType?: string })?.touchType === "stylus") { drag.current = null; return; }
    const t = e.touches[0];
    cancelAnimationFrame(sx.current.raf);
    drag.current = { x0: t.clientX, y0: t.clientY, start: sx.current.x, on: null, t: performance.now(), lx: t.clientX, v: 0 };
  };
  const onTouchMove = (e: React.TouchEvent) => {
    const d = drag.current; if (!d) return;
    const t = e.touches[0], dx = t.clientX - d.x0, dy = t.clientY - d.y0;
    if (d.on === null) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; d.on = Math.abs(dx) > Math.abs(dy) * 1.2; }
    if (!d.on || !single) return;
    const now = performance.now(), dt = Math.max(1, now - d.t);
    d.v = 0.7 * d.v + 0.3 * ((t.clientX - d.lx) / dt) * 1000; d.t = now; d.lx = t.clientX;
    // past either page the book resists, like pulling against the binding
    const lo = -pw() / 2, hi = pw() / 2, raw = d.start + dx;
    setX(raw > hi ? hi + (raw - hi) * 0.35 : raw < lo ? lo + (raw - lo) * 0.35 : raw);
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const d = drag.current; drag.current = null;
    if (!d || !d.on) { if (d && d.on === null) springTo(targetOf(half)); return; }
    const dx = (e.changedTouches[0]?.clientX ?? d.lx) - d.x0;
    if (!single) { if (Math.abs(dx) > 60) goto(dx < 0 ? Math.min(n - 1, idx + 1) : Math.max(0, idx - 1)); return; }
    sx.current.v = d.v;
    // a quarter of a page, or a quick flick, is enough to move the book (where it would coast to, with its speed)
    const W = pw(), coast = sx.current.x + d.v * 0.2, speed = Math.min(1, Math.abs(d.v) / 2500);
    if (half === 0) {
      if (coast < W / 2 - W * 0.25) { toHalf(1, speed); return; }
      if (dx > W * 0.25 && idx > 0) { goto(idx - 1, 1); return; }   // pulled past the left page: the page before
    } else {
      if (coast > -W / 2 + W * 0.25) { toHalf(0, speed); return; }
      if (dx < -W * 0.25 && idx < n - 1) { goto(idx + 1, 0); return; } // pulled past the right page: turn the page
    }
    springTo(targetOf(half));
  };
  if (!sec) return <div id="diary" aria-hidden="true" />;
  const S = SECTIONS[sec], n = S.tabs.length;
  const fwd = flip ? flip.to > flip.from : true;
  const cls = ["show", "open", "opened"].slice(0, ["", "show", "open", "opened"].indexOf(phase)).join(" ");

  // the pages under a turning leaf are the ones it uncovers
  const L = flip ? (fwd ? flip.from : flip.to) : idx, R = flip ? (fwd ? flip.to : flip.from) : idx;
  const left = <PageSide sec={sec} i={L} side="left" />, right = <PageSide sec={sec} i={R} side="right" />;
  const leaf = !flip ? null : (
      <div className={"leaf " + (fwd ? "fwd" : "bwd")} style={{ ["--fd" as string]: FLIP_MS + "ms" }}>
        <div className="face front"><div className={"pin" + (fwd ? " lined" : "")}><PageSide sec={sec} i={flip.from} side={fwd ? "right" : "left"} /></div></div>
        <div className="face back"><div className={"pin" + (fwd ? "" : " lined")}><PageSide sec={sec} i={flip.to} side={fwd ? "left" : "right"} /></div></div>
      </div>
    );

  return (
    <div id="diary" className={cls} aria-hidden={!phase} role="dialog" aria-modal="true" aria-label={S.title}
      onClick={e => { if (e.target === e.currentTarget && phase === "opened") close(); }}>
      <button className="d-home" onClick={close}><HomeIcon />Home</button>
      <button className="d-close" onClick={close} aria-label="Close the diary" title="Close (Esc)">✕</button>
      <div className="d-title">{S.title}<small>{S.sub}</small></div>
      <div className="book" ref={bookRef} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}>
        <div className="board" />
        <div className="page left"><div className="pin" id="pL">{left}</div></div>
        <div className="page right"><div className="pin lined" id="pR">{right}</div></div>
        <div className="rings" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</div>
        <div className="tabs" role="tablist" ref={tabsRef}
          onKeyDown={e => {
            if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); goto(Math.min(n - 1, idx + 1)); }
            if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); goto(Math.max(0, idx - 1)); }
          }}>
          {S.tabs.map((t, i) => (
            <button key={t.id} className={"tab" + (i === idx ? " on" : "")} role="tab" aria-selected={i === idx} style={{ ["--tc" as string]: TAB_COLORS[i % TAB_COLORS.length] }} onClick={() => goto(i)}>{t.label}</button>
          ))}
        </div>
        <div className="cover">
          <div className="face front"><div className="plate"><b>{S.title}</b><small>{S.sub}</small></div><div className="clasp" /></div>
          <div className="face back"><div className="pin"><PageSide sec={sec} i={idx} side="left" /></div></div>
        </div>
        {leaf}
      </div>
      {single && phase === "opened" && (
        <nav className="half-nav" aria-label="Pages">
          <button aria-label="Left page" disabled={half === 0} onClick={() => toHalf(0)}>‹</button>
          <span className="hn-dots" aria-hidden="true"><i className={half === 0 ? "on" : ""} /><i className={half === 1 ? "on" : ""} /></span>
          <span className="sr-only" aria-live="polite">{half === 0 ? "Left page" : "Right page"}</span>
          <button aria-label="Right page" disabled={half === 1} onClick={() => toHalf(1)}>›</button>
        </nav>
      )}
    </div>
  );
}
