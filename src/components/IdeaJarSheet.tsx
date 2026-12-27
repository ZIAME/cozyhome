"use client";
import { useEffect, useRef, useState } from "react";
import { dropIdea, useIdeaOfTheDay } from "@/lib/ideajar";

/** The idea jar's little card: today's idea, another one if you want, and a slot to drop new ideas in. */
export function IdeaJarSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { idea, fromJar, count, canSwap, another } = useIdeaOfTheDay();
  const [text, setText] = useState("");
  const [dropped, setDropped] = useState(false);
  const [spin, setSpin] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!open) { setText(""); setDropped(false); } }, [open]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [open, onClose]);
  useEffect(() => { if (!dropped) return; const t = setTimeout(() => setDropped(false), 2200); return () => clearTimeout(t); }, [dropped]);
  return (
    <div className={"jar-sheet" + (open ? " open" : "")} aria-hidden={!open} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="card" role="dialog" aria-modal="true" aria-labelledby="jarTitle">
        <div className="eyebrow">Idea jar</div>
        <h2 id="jarTitle">Today’s idea</h2>
        <div className="jar-idea" key={spin} aria-live="polite">
          <p>{idea}</p>
          <small>{fromJar ? `From your jar · ${count} idea${count === 1 ? "" : "s"} inside` : "A starter idea · drop your own in below"}</small>
        </div>
        {canSwap && <button type="button" className="jar-swap" onClick={() => { another(); setSpin(n => n + 1); }}>Another one</button>}
        <form className="jar-drop" onSubmit={async e => {
          e.preventDefault(); if (!text.trim()) return;
          await dropIdea(text); setText(""); setDropped(true); input.current?.focus();
        }}>
          <label htmlFor="jarIn">Drop an idea in</label>
          <div className="jar-row">
            <input id="jarIn" ref={input} value={text} maxLength={200} placeholder="Something to try one day…" onChange={e => setText(e.target.value)} />
            <button type="submit" disabled={!text.trim()}>Drop in</button>
          </div>
          <p className="jar-ok" aria-live="polite">{dropped ? "In the jar ✓" : ""}</p>
        </form>
        <button type="button" className="jar-back" onClick={onClose}>Back home</button>
      </div>
    </div>
  );
}
