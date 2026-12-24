"use client";
import { useRef } from "react";

const MAX = 240; // four hours
const R = 84, C = 2 * Math.PI * R;
export const durText = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`);

/**
 * A kitchen-timer dial for the focus length: drag the knob around. One turn is an hour; keep turning for more
 * (up to four hours). Arrow keys step a minute, Page Up/Down five.
 */
export function FocusDial({ minutes, onChange, children }: { minutes: number; onChange: (m: number) => void; children?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const set = (m: number) => onChange(Math.max(1, Math.min(MAX, Math.round(m))));
  const angleAt = (x: number, y: number) => {
    const r = box.current!.getBoundingClientRect();
    const a = Math.atan2(x - (r.left + r.width / 2), -(y - (r.top + r.height / 2))); // 0 at the top, clockwise
    return ((a / (2 * Math.PI)) * 60 + 60) % 60; // in minutes on the face
  };
  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    let last = angleAt(e.clientX, e.clientY), total = minutes;
    // a tap on the face jumps there (within the current hour); a drag turns the dial
    const hour = Math.floor((minutes - 0.001) / 60) * 60;
    total = hour + (last < 1 && hour > 0 ? 60 : last); set(total);
    const move = (ev: PointerEvent) => {
      const a = angleAt(ev.clientX, ev.clientY);
      let d = a - last; if (d > 30) d -= 60; if (d < -30) d += 60; // across 12 o'clock
      last = a; total = Math.max(1, Math.min(MAX, total + d)); set(total);
    };
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  };
  const inHour = minutes % 60 === 0 ? 60 : minutes % 60, hours = Math.floor((minutes - 1) / 60);
  const knob = (inHour / 60) * 2 * Math.PI - Math.PI / 2; // from 12 o'clock
  return (
    <div className="tring dial" ref={box} role="slider" tabIndex={0} aria-label="Focus length" aria-valuemin={1} aria-valuemax={MAX} aria-valuenow={minutes} aria-valuetext={durText(minutes)}
      onPointerDown={down}
      onKeyDown={e => {
        const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 }[e.key];
        if (d) { e.preventDefault(); set(minutes + d); } else if (e.key === "Home") set(1); else if (e.key === "End") set(MAX);
      }}>
      <svg viewBox="0 0 190 190" aria-hidden="true">
        <circle cx="95" cy="95" r={R} fill="none" stroke="#F1DDBD" strokeWidth="12" />
        {hours > 0 && <circle cx="95" cy="95" r={R} fill="none" stroke="#F2C27A" strokeWidth="12" />}
        <circle cx="95" cy="95" r={R} fill="none" stroke="#E07A35" strokeWidth="12" strokeLinecap="round" transform="rotate(-90 95 95)" strokeDasharray={C.toFixed(1)} strokeDashoffset={(C * (1 - inHour / 60)).toFixed(1)} />
        {Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * 2 * Math.PI; return <line key={i} x1={95 + Math.cos(a) * 66} y1={95 + Math.sin(a) * 66} x2={95 + Math.cos(a) * (i % 3 ? 70 : 73)} y2={95 + Math.sin(a) * (i % 3 ? 70 : 73)} stroke="#D9BC94" strokeWidth={i % 3 ? 1.2 : 2} strokeLinecap="round" />; })}
        <circle cx={95 + Math.cos(knob) * R} cy={95 + Math.sin(knob) * R} r="11" fill="#FFF6E8" stroke="#E07A35" strokeWidth="3" />
      </svg>
      {children}
    </div>
  );
}
