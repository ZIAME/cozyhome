"use client";
import { useEffect, useRef, useState } from "react";
import type { Item } from "@/lib/db";
import { removeFramePhoto, setFramePhoto } from "@/lib/frames";
import { Photo } from "@/diary/mind";

/** Put a photo of your own in an empty picture frame on the wall, change it, or take it out. */
export function FrameSheet({ spot, label, current, onClose }: { spot: string | null; label: string; current?: Item; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sure, setSure] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  useEffect(() => { setErr(""); setSure(false); }, [spot]);
  useEffect(() => {
    if (!spot) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [spot, onClose]);
  return (
    <div className={"frame-sheet" + (spot ? " open" : "")} aria-hidden={!spot} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="card" role="dialog" aria-modal="true" aria-labelledby="frTitle">
        <div className="eyebrow">{label}</div>
        <h2 id="frTitle">{current ? "Your photo" : "Add a photo"}</h2>
        <div className="fr-preview">
          {current?.blob ? <Photo blob={current.blob} id={current.id} alt="The photo in this frame" /> : <span>Your own picture hangs here, on your wall.</span>}
        </div>
        {err && <p className="fr-err" role="alert">{err}</p>}
        <input ref={pick} type="file" accept="image/*" hidden onChange={async e => {
          const f = e.target.files?.[0]; e.target.value = ""; if (!f || !spot) return;
          setBusy(true); setErr("");
          try { await setFramePhoto(spot, f, current); onClose(); }
          catch (x) { setErr(x instanceof Error ? x.message : "That photo couldn’t be opened."); }
          finally { setBusy(false); }
        }} />
        <div className="fr-actions">
          <button type="button" className="fr-main" disabled={busy} onClick={() => pick.current?.click()}>{busy ? "Adding…" : current ? "Change photo" : "Choose a photo"}</button>
          {current && <button type="button" className={"fr-remove" + (sure ? " sure" : "")} onClick={async () => { if (!sure) { setSure(true); return; } await removeFramePhoto(current); onClose(); }}>{sure ? "Tap again to remove" : "Remove photo"}</button>}
          <button type="button" className="fr-back" onClick={onClose}>Back home</button>
        </div>
      </div>
    </div>
  );
}
