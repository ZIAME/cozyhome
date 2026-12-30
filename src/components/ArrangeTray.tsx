"use client";
/**
 * Arrange mode's tray: every tracker that has no spot in the room. The ones still in use (picked, room was full or
 * their spot was emptied) and the ones put away (unpicked, pages kept). Drag a card onto any furniture to bring it
 * back, or tap "Put back" and then a spot. Delete erases its pages for good.
 */
import { useEffect, useRef, useState } from "react";
import { TRACKER } from "@/room/catalogue";
import { inDrawer, type Layout } from "@/room/layout";
import type { Theme } from "@/room/theme";
import { deleteTrackerNow, usePutAway } from "@/lib/trash";
import { TrackerIcon } from "./Arrange";

type Lift = { id: string; x: number; y: number; dx: number; dy: number; w: number };

export function ArrangeTray({ theme, layout, placing, setPlacing, onDrop, onDeleted }: {
  theme: Theme; layout: Layout;
  /** The tracker waiting for a tap on a spot ("Put back"), if any. */
  placing: string | null; setPlacing: (id: string | null) => void;
  onDrop: (spot: string, tracker: string) => void;
  onDeleted: (tracker: string) => void;
}) {
  const away = usePutAway(layout.picked) ?? [];
  const waiting = inDrawer(layout).filter(id => TRACKER[id] && !TRACKER[id].always);
  const rows = [
    ...waiting.map(id => ({ id, note: "In use · no spot yet" })),
    ...away.filter(a => TRACKER[a.id] && !TRACKER[a.id].always).map(a => ({ id: a.id, note: `Put away · ${a.n} entr${a.n === 1 ? "y" : "ies"}${a.photos ? ` · ${a.photos} photo${a.photos === 1 ? "" : "s"}` : ""}` })),
  ];
  const [folded, setFolded] = useState(false);
  const [sure, setSure] = useState<string | null>(null);
  const [lift, setLift] = useState<Lift | null>(null);
  const liftRef = useRef<Lift | null>(null); liftRef.current = lift;
  const over = useRef<string | null>(null);
  const swallow = useRef(false);
  // while a tracker waits for a tap on a spot, the tray folds down to its header so every spot can be reached
  const [wasFolded, setWasFolded] = useState(false);
  useEffect(() => {
    if (placing) { setWasFolded(folded); setFolded(true); } else setFolded(wasFolded);
  }, [!!placing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(null), 4000); return () => clearTimeout(t); }, [sure]);

  const spotAt = (x: number, y: number) => {
    // the furniture itself, or its name tag (arrange mode puts one over every spot)
    const g = document.elementFromPoint(x, y)?.closest<HTMLElement | SVGGElement>("#room .spot[data-spot], .arr-tag[data-spot]");
    const id = g?.dataset.spot;
    return id && theme.spots.some(s => s.id === id) ? id : null;
  };
  const mark = (id: string | null) => {
    if (over.current === id) return;
    document.querySelectorAll(".spot.drop-over").forEach(g => g.classList.remove("drop-over"));
    if (id) document.querySelectorAll(`#room .spot[data-spot="${id}"], .arr-tag[data-spot="${id}"]`).forEach(g => g.classList.add("drop-over"));
    over.current = id;
  };

  // while a card is held: it follows the pointer, the spot under it lights up, the page doesn't scroll
  useEffect(() => {
    if (!lift) return;
    const mv = (e: PointerEvent) => { const l = liftRef.current; if (!l) return; setLift({ ...l, x: e.clientX, y: e.clientY }); mark(spotAt(e.clientX, e.clientY)); };
    const up = () => {
      const l = liftRef.current, spot = over.current;
      mark(null); setLift(null);
      setTimeout(() => { swallow.current = false; }, 60); // only the click that ends this drag is swallowed
      if (l && spot) onDrop(spot, l.id);
    };
    const noScroll = (e: TouchEvent) => e.preventDefault();
    addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up);
    document.addEventListener("touchmove", noScroll, { passive: false });
    return () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); document.removeEventListener("touchmove", noScroll); };
  }, [!!lift]); // eslint-disable-line react-hooks/exhaustive-deps

  // the list scrolls sideways, so a finger lifts a card after a short hold; a mouse or pen once it moves
  const press = (e: React.PointerEvent<HTMLElement>, id: string) => {
    if (e.button !== 0 || (e.target as Element).closest("button")) return;
    const card = e.currentTarget, r = card.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, touch = e.pointerType === "touch";
    let timer = 0, done = false;
    const go = (x: number, y: number) => {
      if (done) return; done = true; clear(); swallow.current = true; setPlacing(null);
      setLift({ id, x, y, dx: x0 - r.left, dy: y0 - r.top, w: r.width });
      try { navigator.vibrate?.(12); } catch { /* not everywhere */ }
    };
    const mv = (ev: PointerEvent) => {
      const far = Math.hypot(ev.clientX - x0, ev.clientY - y0);
      if (touch) { if (far > 8) clear(); } else if (far > 6) go(ev.clientX, ev.clientY);
    };
    const clear = () => { clearTimeout(timer); removeEventListener("pointermove", mv); removeEventListener("pointerup", clear); removeEventListener("pointercancel", clear); };
    if (touch) timer = window.setTimeout(() => go(x0, y0), 250);
    addEventListener("pointermove", mv); addEventListener("pointerup", clear); addEventListener("pointercancel", clear);
  };
  // the tray's list listens from the start, so the browser lets a held card stop the scroll
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = list.current; if (!el) return;
    const hold = (e: TouchEvent) => { if (liftRef.current) e.preventDefault(); };
    el.addEventListener("touchmove", hold, { passive: false });
    return () => el.removeEventListener("touchmove", hold);
  }, [folded, rows.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const lifted = lift ? TRACKER[lift.id] : null;
  return (
    <>
      <section className={"atray" + (folded ? " folded" : "") + (lift ? " lifting" : "")} aria-label="Trackers outside the room" onClickCapture={e => { if (swallow.current) { swallow.current = false; e.stopPropagation(); } }}>
        <header>
          <b>Outside the room <span>{rows.length}</span></b>
          <small>{placing ? `Now tap a spot to put ${TRACKER[placing]?.title} there` : rows.length ? "Drag one onto any furniture to bring it back" : "Every tracker you use has a spot"}</small>
          {placing
            ? <button type="button" className="atray-fold" onClick={() => setPlacing(null)}>Cancel</button>
            : <button type="button" className="atray-fold" aria-expanded={!folded} onClick={() => setFolded(!folded)}>{folded ? "Show ▴" : "Hide ▾"}</button>}
        </header>
        {!folded && rows.length > 0 && (
          <div className="atray-list" ref={list}>
            {rows.map(({ id, note }) => {
              const t = TRACKER[id];
              return (
                <div key={id} className={"acard" + (lift?.id === id ? " lifted" : "") + (placing === id ? " placing" : "")} onPointerDown={e => press(e, id)}>
                  <span className="tchip" style={{ background: t.colour, color: t.deep }}><TrackerIcon t={t} /></span>
                  <span className="acard-t"><b>{t.title}</b><small>{note}</small></span>
                  <span className="acard-a">
                    <button type="button" className="acard-put" aria-pressed={placing === id} onClick={() => setPlacing(placing === id ? null : id)}>{placing === id ? "Cancel" : "Put back"}</button>
                    <button type="button" className={"acard-del" + (sure === id ? " sure" : "")}
                      aria-label={sure === id ? `Tap again to delete everything in ${t.title} for good` : `Delete ${t.title}'s data`}
                      onClick={async () => {
                        if (sure !== id) { setSure(id); return; }
                        setSure(null); if (placing === id) setPlacing(null);
                        await deleteTrackerNow(id); onDeleted(id);
                      }}>{sure === id ? "Yes, delete" : "Delete"}</button>
                  </span>
                </div>
              );
            })}
          </div>
        )}
        {sure && <p className="atray-warn" role="alert">This erases every entry and photo in {TRACKER[sure]?.title}{sure === "deen" ? ", prayer days included," : ""} on all your devices. It can’t be undone.</p>}
      </section>
      {lift && lifted && (
        <div className="acard aghost" aria-hidden="true" style={{ left: lift.x - lift.dx, top: lift.y - lift.dy, width: lift.w }}>
          <span className="tchip" style={{ background: lifted.colour, color: lifted.deep }}><TrackerIcon t={lifted} /></span>
          <span className="acard-t"><b>{lifted.title}</b><small>Drop it on a spot</small></span>
        </div>
      )}
    </>
  );
}
