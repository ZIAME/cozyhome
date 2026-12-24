"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Theme } from "@/room/theme";
import type { Layout } from "@/room/layout";
import { TRACKER } from "@/room/catalogue";
import { drawProp, ghost, tintId } from "@/room/props";
import type { NextTask } from "@/lib/due";
import { Cat } from "./Cat";
import { playClick } from "@/lib/sfx";

/** Lamps switched by hand: on/off per lamp, and whether it was dark when they were switched. */
type LampSet = { dark: boolean; l?: boolean; r?: boolean };
import { TrackerIcon } from "./Arrange";
import { TOUCH_ZOOM, useMedia } from "@/hooks/useMedia";
import type { SkyState } from "@/lib/sky";
import type { DayTimes } from "@/lib/prayer";
import type { FocusView } from "@/hooks/useFocus";

export type RoomLabel = { title: string; sub: string };
type Props = {
  theme: Theme; layout: Layout; arranging: boolean;
  /** Written on the theme's name frame. */
  name: string;
  /** Play the "room builds itself" animation (after onboarding). */
  reveal: boolean;
  sky: SkyState; P: DayTimes; min: number;
  prayedDots: boolean[];
  focus: FocusView;
  /** Label for a spot id (a theme spot or a fixed object). */
  label: (spot: string) => RoomLabel;
  onEnter: (spot: string) => void;
  zoomSpot: string | null; zoomFade: boolean;
  /** The cat: what it suggests, whether it's sleeping time, and what tapping it opens. */
  cat: { next: NextTask; night: boolean; onOpen: (t: NextTask) => void };
  /** Your own photos in empty picture frames: spot id → image URL. */
  frames?: Record<string, string>;
};
const NO_FRAMES: Record<string, string> = {};

/** A photo fitted into a frame's print, on the frame's wall. */
function framePic(spot: import("@/room/theme").Spot, url: string) {
  const p = spot.prop; if (p.kind !== "card") return "";
  const m = `matrix(1 ${p.wall === "left" ? -0.5774 : 0.5774} 0 1 ${p.at[0]} ${p.at[1]})`;
  return `<g transform="${m}"><image href="${url}" width="${p.w}" height="${p.h}" preserveAspectRatio="xMidYMid slice"/></g>`;
}

const sl = (x: number) => (x - 153.5) * 0.5774; // slant of the window glass

function windowSky(min: number, P: DayTimes, sky: SkyState) {
  const day = min >= P.Sunrise - 20 && min <= P.Maghrib + 15;
  let s = "";
  if (day) {
    const t = Math.min(1, Math.max(0, (min - P.Sunrise) / (P.Maghrib - P.Sunrise)));
    const x = 162 + 50 * t, y = 183 - 36 * Math.sin(Math.PI * t) - sl(x);
    s += `<circle cx="${x}" cy="${y}" r="14" fill="#FFD36B" opacity=".25"/><circle cx="${x}" cy="${y}" r="7.5" fill="#FFD36B"/>`;
    const cx = 158 + ((min / 3) % 60), op = (sky.c * 0.85).toFixed(2);
    s += `<ellipse cx="${cx}" cy="${152 - sl(cx)}" rx="9" ry="3" fill="#fff" opacity="${op}"/><ellipse cx="${cx + 5}" cy="${150.5 - sl(cx + 5)}" rx="5" ry="3" fill="#fff" opacity="${op}"/>`;
  } else {
    const mx = 200, my = 152 - sl(200);
    s += `<circle cx="${mx}" cy="${my}" r="10" fill="#FFF3D2" opacity=".18"/><circle cx="${mx}" cy="${my}" r="6" fill="#FFF3D2"/><circle cx="${mx + 2.6}" cy="${my - 1.8}" r="5.2" fill="${sky.wt}"/>`;
    [[160, 170], [168, 150], [178, 162], [186, 146], [214, 160], [218, 170], [192, 172], [208, 146], [172, 176]].forEach(([x, v], i) => {
      s += `<circle cx="${x}" cy="${v - sl(x)}" r="${i % 3 ? 0.6 : 0.95}" fill="#FFF3D6" opacity="${(0.4 + 0.6 * sky.s).toFixed(2)}"/>`;
    });
  }
  return s;
}


const SPARK = (x: number, y: number, spot: string, i: number) =>
  `<path class="spark" data-spot="${spot}" style="animation-delay:${(i * 0.37) % 2.8}s" d="M${x} ${y - 4.5}Q${x + 0.6} ${y - 0.6} ${x + 4.5} ${y}Q${x + 0.6} ${y + 0.6} ${x} ${y + 4.5}Q${x - 0.6} ${y + 0.6} ${x - 4.5} ${y}Q${x - 0.6} ${y - 0.6} ${x} ${y - 4.5}Z" fill="#FFE2A3"/>`;
/**
 * The isometric room. Each spot shows the art's own object, or another tracker's object drawn in its colours.
 * Every object in the room lifts, glows and shows a label; the screens, window, lamps and clock are live.
 * In arrange mode every spot is clickable and shows a badge (+ when empty).
 */
export function Room({ theme, layout, arranging, name, reveal, sky, P, min, prayedDots, focus, label, onEnter, zoomSpot, zoomFade, cat, frames = NO_FRAMES }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const armed = useRef<string | null>(null);
  const html = useMemo(() => ({ __html: theme.art }), [theme]);
  const labelRef = useRef(label); labelRef.current = label;
  const enterRef = useRef(onEnter); enterRef.current = onEnter;
  const arrangingRef = useRef(arranging); arrangingRef.current = arranging;

  const svg = () => stage.current?.querySelector<SVGSVGElement>("#room") ?? null;
  const groupsOf = (spot: string) => Array.from(stage.current?.querySelectorAll<SVGGElement>(`.spot.hot[data-spot="${spot}"]`) ?? []);
  const rectOf = (spot: string) => {
    const s = stage.current!.getBoundingClientRect(), rs = groupsOf(spot).map(g => g.getBoundingClientRect()).filter(r => r.width || r.height);
    if (!rs.length) return { x: s.width / 2, y: s.height / 2, cy: s.height / 2, w: s.width, h: s.height };
    const l = Math.min(...rs.map(r => r.left)), t = Math.min(...rs.map(r => r.top)), r = Math.max(...rs.map(r => r.right)), b = Math.max(...rs.map(r => r.bottom));
    return { x: (l + r) / 2 - s.left, y: t - s.top, cy: (t + b) / 2 - s.top, w: s.width, h: s.height };
  };

  // wire up every spot once per theme; handlers only act while the spot is "hot"
  useEffect(() => {
    const root = stage.current!;
    const offs: (() => void)[] = [];
    root.querySelectorAll<SVGGElement>(".spot").forEach(g => {
      const spot = g.dataset.spot!;
      const on = (type: string, fn: EventListener) => {
        const h: EventListener = e => { if (g.classList.contains("hot")) fn(e); };
        g.addEventListener(type, h); offs.push(() => g.removeEventListener(type, h));
      };
      on("pointerenter", (e) => { if ((e as PointerEvent).pointerType !== "touch") setActive(spot); });
      on("pointerleave", (e) => { if ((e as PointerEvent).pointerType !== "touch") setActive(a => (a === spot ? null : a)); });
      on("focus", () => setActive(spot));
      on("blur", () => setActive(a => (a === spot ? null : a)));
      on("keydown", (e) => { const k = (e as KeyboardEvent).key; if (k === "Enter" || k === " ") { e.preventDefault(); setActive(null); enterRef.current(spot); } });
      on("click", (e) => {
        if (!arrangingRef.current && matchMedia("(hover:none)").matches && armed.current !== spot) { armed.current = spot; setActive(spot); e.stopPropagation(); return; }
        armed.current = null; setActive(null); enterRef.current(spot);
      });
    });
    const outside = (e: MouseEvent) => { if (!(e.target as Element).closest(".spot.hot")) { armed.current = null; setActive(null); } };
    document.addEventListener("click", outside);
    return () => { offs.forEach(f => f()); document.removeEventListener("click", outside); };
  }, [theme]);

  // put each tracker's object on its spot
  useEffect(() => {
    const root = stage.current!;
    const all = <T extends Element>(s: string) => Array.from(root.querySelectorAll<T>(s));
    const ctx = { prayedDots };
    const hot: string[] = [];
    const quiet = new Set<string>(); // clickable, but no sparkle
    for (const spot of theme.spots) {
      const p = layout.spots[spot.id], t = p ? TRACKER[p.tracker] : undefined;
      const own = !!t && spot.native?.tracker === t.id, tint = !!t && !own && spot.prop.kind === "tint";
      const nativeShows = t ? own || tint : !!spot.decor;
      all<SVGGElement>(`.native[data-spot="${spot.id}"]`).forEach(g => {
        g.style.display = nativeShows ? "" : "none";
        if (tint) g.setAttribute("filter", `url(#${tintId(spot)})`); else g.removeAttribute("filter");
      });
      const pic = !t && !arranging && spot.decor ? frames[spot.id] : undefined;
      const alt = t && !own ? drawProp(spot, t, ctx) : !t && arranging ? ghost(spot) : pic ? framePic(spot, pic) : "";
      all(`.alt[data-spot="${spot.id}"]`).forEach(g => { if (g.innerHTML !== alt) g.innerHTML = alt; });
      if (t || arranging) hot.push(spot.id);
      else if (spot.decor) { hot.push(spot.id); quiet.add(spot.id); } // an empty frame takes a photo of your own
    }
    if (!arranging) hot.push(...theme.fixed.map(f => f.id));
    const isHot = new Set(hot);
    hot.forEach((id, i) => all<SVGGElement>(`.spot[data-spot="${id}"]`).forEach(g => g.style.setProperty("--d", `${i * 0.11}s`)));
    const firsts = new Set<string>();
    all<SVGGElement>(".spot").forEach(g => {
      const id = g.dataset.spot!, on = isHot.has(id);
      g.classList.toggle("hot", on);
      const first = on && !firsts.has(id); if (first) firsts.add(id);
      if (first) { g.setAttribute("tabindex", "0"); g.setAttribute("role", "button"); g.setAttribute("aria-label", labelRef.current(id).title); }
      else { g.removeAttribute("tabindex"); g.removeAttribute("role"); g.removeAttribute("aria-label"); }
    });
    // sparkles hint at clickable things (not while arranging: then every spot gets a name tag instead)
    const layer = root.querySelector("#sparkles")!;
    layer.innerHTML = arranging ? "" : hot.filter(id => !quiet.has(id)).map((id, i) => {
      const bbs = groupsOf(id).map(g => g.getBBox()).filter(b => b.width || b.height);
      if (!bbs.length) return "";
      const x = Math.max(...bbs.map(b => b.x + b.width)) - 4, y = Math.min(...bbs.map(b => b.y)) - 2;
      return SPARK(x, y, id, i);
    }).join("");
    setActive(a => (a && isHot.has(a) ? a : null));
    placeTags();
  }, [theme, layout, arranging, prayedDots, frames]); // eslint-disable-line react-hooks/exhaustive-deps

  // arrange mode: a name tag on every spot, saying which tracker sits there (or that it's empty)
  const [tags, setTags] = useState<{ id: string; x: number; y: number }[]>([]);
  const placeTags = () => {
    if (!arranging || !stage.current) { setTags([]); return; }
    setTags(theme.spots.map(sp => { const r = rectOf(sp.id); return { id: sp.id, x: r.x, y: r.cy }; }));
  };
  useEffect(() => {
    if (!arranging) return;
    addEventListener("resize", placeTags);
    return () => removeEventListener("resize", placeTags);
  });
  // tags near each other (the three desk screens, the shelf and its frame…) get nudged apart, top to bottom
  const [nudge, setNudge] = useState<Record<string, number>>({});
  useLayoutEffect(() => {
    if (!tags.length || !stage.current) { setNudge({}); return; }
    const els = Array.from(stage.current.querySelectorAll<HTMLElement>(".arr-tag"));
    const boxes = els.map(el => ({ id: el.dataset.spot!, w: el.offsetWidth, h: el.offsetHeight, x: tags.find(t => t.id === el.dataset.spot)!.x, y: tags.find(t => t.id === el.dataset.spot)!.y }));
    boxes.sort((a, b) => a.y - b.y);
    const placed: { x: number; y: number; w: number; h: number }[] = [], out: Record<string, number> = {};
    for (const b of boxes) {
      let dy = 0;
      const hits = (y: number) => placed.some(p => Math.abs(p.x - b.x) < (p.w + b.w) / 2 + 3 && Math.abs(p.y - y) < (p.h + b.h) / 2 + 3);
      for (let i = 0; i < 12 && hits(b.y + dy); i++) dy += b.h / 2 + 2;
      placed.push({ x: b.x, y: b.y + dy, w: b.w, h: b.h }); out[b.id] = dy;
    }
    setNudge(out);
  }, [tags]);

  // the owner's name on the wall frame
  useEffect(() => {
    const g = stage.current?.querySelector("#nameplate"), np = theme.nameplate;
    if (!g || !np) return;
    const n = name.trim(), first = n ? (/s$/i.test(n) ? `${n}’` : `${n}’s`) : "My";
    const fs = (text: string, max: number) => Math.min(max, (np.w * 0.9) / (Math.max(text.length, 1) * 0.56));
    const esc = (t: string) => t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
    const f1 = fs(first, 4.2), f2 = Math.min(fs("Home", 4.2), f1 * 1.15);
    g.innerHTML = `<g font-family="Fredoka, Nunito, sans-serif" font-weight="600" fill="${np.colour}" text-anchor="middle">` +
      `<text x="${np.w / 2}" y="${np.h * 0.45}" font-size="${f1.toFixed(2)}">${esc(first)}</text>` +
      `<text x="${np.w / 2}" y="${np.h * 0.45 + f1 * 0.4 + f2}" font-size="${f2.toFixed(2)}">Home</text></g>`;
  }, [name, theme]);

  // highlight + label for the active object
  useEffect(() => {
    const root = stage.current!;
    root.querySelectorAll(".spot.on").forEach(g => g.classList.remove("on"));
    root.querySelectorAll(".spark.hide").forEach(s => s.classList.remove("hide"));
    if (!active) { setPos(null); return; }
    groupsOf(active).forEach(g => g.classList.add("on"));
    root.querySelectorAll(`.spark[data-spot="${active}"]`).forEach(s => s.classList.add("hide"));
    const r = rectOf(active); setPos({ x: r.x, y: r.y });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, layout, arranging]);

  // light and window follow the time of day
  useEffect(() => {
    const root = stage.current!;
    const q = <T extends Element>(s: string) => root.querySelector<T>(s);
    q("#tint")?.setAttribute("fill", sky.tc); q("#tint")?.setAttribute("opacity", sky.to.toFixed(3));
    q("#screenGlowE")?.setAttribute("opacity", (0.7 * sky.l).toFixed(3));
    q("#swTop")?.setAttribute("stop-color", sky.wt); q("#swBot")?.setAttribute("stop-color", sky.wb);
    const win = q("#winSky"); if (win) win.innerHTML = windowSky(min, P, sky);
  }, [sky, min, P]);

  // floor lamps: tap to switch. A switch holds until day turns to night (or back); then the lamps follow the sky again.
  const dark = sky.l > 0.5;
  const [lampSet, setLampSet] = useState<LampSet>({ dark: false });
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem("lamps") ?? "null"); if (v && typeof v === "object") setLampSet(v); } catch { /* fine */ } }, []);
  const lampOn = (side: "l" | "r") => (lampSet.dark === dark && typeof lampSet[side] === "boolean" ? lampSet[side]! : null);
  const lampRef = useRef({ lampOn, dark }); lampRef.current = { lampOn, dark };
  useEffect(() => {
    const root = stage.current!;
    for (const side of ["l", "r"] as const) {
      const on = lampOn(side), g = root.querySelector(`#glow${side.toUpperCase()}`);
      g?.setAttribute("opacity", (on === null ? sky.l : on ? 1 : 0).toFixed(3));
      root.querySelector(`.lamp[data-lamp="${side}"]`)?.classList.toggle("lit", on === null ? dark : on);
      root.querySelector(`.lamp[data-lamp="${side}"]`)?.setAttribute("aria-pressed", String(on === null ? dark : on));
    }
  });
  useEffect(() => {
    const root = stage.current!;
    const flip = (g: SVGGElement) => {
      const side = g.dataset.lamp as "l" | "r", { lampOn, dark } = lampRef.current;
      const now = lampOn(side) ?? dark;
      setLampSet(prev => {
        const base: LampSet = prev.dark === dark ? prev : { dark };
        const next = { ...base, [side]: !now };
        try { localStorage.setItem("lamps", JSON.stringify(next)); } catch { /* fine */ }
        return next;
      });
      playClick(!now);
      g.classList.remove("click"); void g.getBBox(); g.classList.add("click");
    };
    const offs = Array.from(root.querySelectorAll<SVGGElement>(".lamp")).map(g => {
      const click = (e: Event) => { e.stopPropagation(); flip(g); };
      const key = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(g); } };
      g.addEventListener("click", click); g.addEventListener("keydown", key);
      return () => { g.removeEventListener("click", click); g.removeEventListener("keydown", key); };
    });
    return () => offs.forEach(f => f());
  }, [theme]);

  // the wall clock: real time when idle, a countdown wedge while focusing
  useEffect(() => {
    const root = stage.current!;
    const set = (id: string, deg: number) => root.querySelector(`#${id}`)?.setAttribute("transform", `rotate(${deg})`);
    const tick = () => {
      const w = root.querySelector("#ckWedge"); if (!w) return;
      const left = focus.left(), active = focus.running || focus.paused;
      if (active) {
        const frac = left / focus.dur, a = frac * 2 * Math.PI, r = 5.8;
        w.setAttribute("d", frac >= 0.999 ? `M0 ${-r}A${r} ${r} 0 1 1 0 ${r}A${r} ${r} 0 1 1 0 ${-r}Z` : frac <= 0 ? "" : `M0 0L0 ${-r}A${r} ${r} 0 ${a > Math.PI ? 1 : 0} 1 ${(r * Math.sin(a)).toFixed(3)} ${(-r * Math.cos(a)).toFixed(3)}Z`);
        set("ckMin", frac * 360); set("ckHour", frac * 30); set("ckSec", (Math.floor(left) % 60) * -6);
      } else {
        w.setAttribute("d", "");
        const d = new Date(), h = d.getHours() % 12, m = d.getMinutes(), s = d.getSeconds();
        set("ckHour", (h + m / 60) * 30); set("ckMin", (m + s / 60) * 6); set("ckSec", s * 6);
      }
      root.querySelector(".clock")?.classList.toggle("running", focus.running);
    };
    tick(); const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [focus]);

  // ring the clock when a session finishes
  useEffect(() => {
    if (!focus.justFinished) return;
    const c = stage.current?.querySelector(".clock"); if (!c) return;
    c.classList.remove("ring"); void (c as SVGGElement).getBBox(); c.classList.add("ring");
    const t = setTimeout(() => c.classList.remove("ring"), 3200);
    return () => clearTimeout(t);
  }, [focus.justFinished]);

  // zoom toward an object when entering it
  useEffect(() => {
    const s = svg(); if (!s) return;
    if (!zoomSpot) { s.style.transform = ""; s.classList.remove("zoom"); return; }
    const r = rectOf(zoomSpot), v = viewRef.current;
    s.style.transformOrigin = `${((r.x - v.x) / v.s / r.w) * 100}% ${((r.cy - v.y) / v.s / r.h) * 100}%`;
    s.style.transform = zoomFade ? "scale(2.4)" : "scale(1.08)";
    s.classList.toggle("zoom", zoomFade);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoomSpot, zoomFade]);

  // ---- zoom and pan on touch screens (phones and tablets): pinch or + to zoom, drag to move. Zoomed in, the room spreads over the whole
  // screen; it can move about but its edges never come inside the screen's (or, when smaller, it stays on screen).
  const mobile = useMedia(TOUCH_ZOOM);
  const mobileRef = useRef(mobile); mobileRef.current = mobile;
  const [view, setView] = useState({ s: 1, x: 0, y: 0 });
  const viewRef = useRef(view); viewRef.current = view;
  /** Where the room sat on screen when zooming began; zoomed views are measured from there. */
  const base = useRef({ left: 0, top: 0, w: 1, h: 1 });
  const MAXZ = 4;
  const clampView = (s: number, x: number, y: number) => {
    if (s <= 1.01) return { s: 1, x: 0, y: 0 };
    s = Math.min(MAXZ, s);
    const b = base.current, VW = innerWidth, VH = innerHeight;
    const axis = (t: number, start: number, size: number, V: number) => {
      const C = size * s, lo = C >= V ? V - C : 0, hi = C >= V ? 0 : V - C;
      return Math.min(hi, Math.max(lo, start + t)) - start;
    };
    return { s, x: axis(x, b.left, b.w, VW), y: axis(y, b.top, b.h, VH) };
  };
  const ensureBase = () => {
    if (viewRef.current.s > 1.01 || !stage.current) return;
    const r = stage.current.getBoundingClientRect(); base.current = { left: r.left, top: r.top, w: r.width, h: r.height };
  };
  /** Zoom to scale s, keeping the screen point (px, py) still. */
  const zoomAt = (s: number, px: number, py: number) => {
    ensureBase();
    const v = viewRef.current, b = base.current, k = Math.min(MAXZ, Math.max(1, s)) / v.s;
    setView(clampView(v.s * k, px - b.left - (px - b.left - v.x) * k, py - b.top - (py - b.top - v.y) * k));
  };
  const dragged = useRef(false);
  useEffect(() => {
    const el = stage.current!;
    const pts = new Map<number, { x: number; y: number }>();
    let start: { d: number; mx: number; my: number; v: typeof view; x: number; y: number } | null = null;
    const pt = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY });
    const begin = () => {
      const a = [...pts.values()], v = viewRef.current;
      if (a.length >= 2) start = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), mx: (a[0].x + a[1].x) / 2, my: (a[0].y + a[1].y) / 2, v, x: 0, y: 0 };
      else if (a.length === 1) start = { d: 0, mx: a[0].x, my: a[0].y, v, x: a[0].x, y: a[0].y };
      else start = null;
    };
    const down = (e: PointerEvent) => {
      if (!mobileRef.current || arrangingRef.current || (e.target as Element).closest(".arr-tag, .zoom-ctl")) return;
      ensureBase(); pts.set(e.pointerId, pt(e)); dragged.current = false; begin();
    };
    const move = (e: PointerEvent) => {
      if (!pts.has(e.pointerId) || !start) return;
      pts.set(e.pointerId, pt(e));
      const a = [...pts.values()], b = base.current;
      if (a.length >= 2 && start.d) {
        const d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), mx = (a[0].x + a[1].x) / 2, my = (a[0].y + a[1].y) / 2;
        const s = Math.min(MAXZ, Math.max(1, start.v.s * d / start.d)), k = s / start.v.s;
        setView(clampView(s, mx - b.left - (start.mx - b.left - start.v.x) * k, my - b.top - (start.my - b.top - start.v.y) * k));
        dragged.current = true;
      } else if (a.length === 1 && start.v.s > 1) {
        const dx = a[0].x - start.x, dy = a[0].y - start.y;
        if (dragged.current || Math.hypot(dx, dy) > 6) { dragged.current = true; setView(clampView(start.v.s, start.v.x + dx, start.v.y + dy)); }
      }
    };
    const up = (e: PointerEvent) => { if (!pts.delete(e.pointerId)) return; begin(); };
    // a drag or pinch is not a tap: swallow the click it ends with
    const click = (e: MouseEvent) => { if (dragged.current) { dragged.current = false; e.stopPropagation(); e.preventDefault(); } };
    el.addEventListener("pointerdown", down);
    addEventListener("pointermove", move);
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
    el.addEventListener("click", click, true);
    // Safari zooms the whole page on a pinch: on the room, the room zooms instead
    const gesture = (e: Event) => { if (mobileRef.current && !arrangingRef.current) e.preventDefault(); };
    el.addEventListener("gesturestart", gesture); el.addEventListener("gesturechange", gesture);
    return () => {
      el.removeEventListener("gesturestart", gesture); el.removeEventListener("gesturechange", gesture);
      el.removeEventListener("pointerdown", down); removeEventListener("pointermove", move);
      removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
      el.removeEventListener("click", click, true);
    };
  }, []);
  // arranging, a bigger screen, or turning the phone: back to the whole room
  useEffect(() => { if (arranging || !mobile) setView({ s: 1, x: 0, y: 0 }); }, [arranging, mobile]);
  useEffect(() => { const r = () => setView({ s: 1, x: 0, y: 0 }); addEventListener("orientationchange", r); return () => removeEventListener("orientationchange", r); }, []);
  const zoomed = view.s > 1.01;
  // while zoomed, the page underneath doesn't scroll and the header and pills step aside
  useEffect(() => {
    document.documentElement.classList.toggle("room-zoomed", zoomed);
    return () => document.documentElement.classList.remove("room-zoomed");
  }, [zoomed]);
  // the label follows its object while you pan and zoom
  useEffect(() => { if (active) { const r = rectOf(active); setPos({ x: r.x, y: r.y }); } placeTags(); }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  const L = active ? label(active) : null;
  return (
    <div className={"stage" + (reveal ? " reveal" : "") + (arranging ? " arranging" : "") + (sky.l > 0.4 ? " lights" : "") + (zoomed ? " zoomed" : "")} ref={stage}>
      <div className="room-clip"><div className="room-svg" dangerouslySetInnerHTML={html}
        style={zoomed ? { left: base.current.left, top: base.current.top, width: base.current.w, height: base.current.h, transform: `translate(${view.x}px,${view.y}px) scale(${view.s})` } : undefined} /></div>
      {!zoomed && <div className="shadow-floor" />}
      {!arranging && mobile && (
        <div className="zoom-ctl">
          <button onClick={e => { e.stopPropagation(); ensureBase(); const r = base.current; if (zoomed) zoomAt(view.s * 1.5, innerWidth / 2, innerHeight / 2); else zoomAt(1.8, r.left + r.w / 2, r.top + r.h / 2); }} disabled={view.s >= MAXZ} aria-label="Zoom in">+</button>
          {zoomed && <button onClick={e => { e.stopPropagation(); setView({ s: 1, x: 0, y: 0 }); }} aria-label="Show the whole room">⤢</button>}
        </div>
      )}
      {arranging && tags.map(tg => {
        const p = layout.spots[tg.id], t = p ? TRACKER[p.tracker] : null, tab = t?.tabs.find(x => x.id === p?.tab);
        const name = t ? (tab && t.tabs.length > 1 && Object.values(layout.spots).filter(q => q.tracker === t.id).length > 1 ? `${t.title} · ${tab.label}` : t.title) : "Empty";
        return (
          <button key={tg.id} data-spot={tg.id} className={"arr-tag" + (t ? "" : " empty")} style={{ left: tg.x, top: tg.y + (nudge[tg.id] ?? 0), ...(t ? { background: t.colour, color: t.deep } : {}) }}
            onClick={e => { e.stopPropagation(); onEnter(tg.id); }} aria-label={`${theme.spots.find(x => x.id === tg.id)?.label}: ${t ? name : "empty"}. Change.`}>
            {t ? <TrackerIcon t={t} size={13} /> : <span aria-hidden="true">+</span>}{name}
          </button>
        );
      })}
      <Cat stage={stage} hidden={arranging || reveal || !!zoomSpot} night={cat.night} next={cat.next} onOpen={cat.onOpen} />
      <div id="label" className={L && pos ? "show" : ""} style={pos ? { left: Math.min(Math.max(pos.x, 90), (stage.current?.clientWidth ?? 9999) - 90), top: Math.max(pos.y, 70) } : undefined} role="status" aria-live="polite">
        <b>{L?.title}</b><small>{L?.sub}</small><span className="tap">{arranging ? "" : "Tap again to enter"}</span>
      </div>
    </div>
  );
}
