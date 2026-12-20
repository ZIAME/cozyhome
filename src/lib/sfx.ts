"use client";
/**
 * Little sounds, made on the fly with Web Audio (no files to download): a soft slide when the book moves
 * across the desk, a page flip when a page turns, and the click of a lamp switch. Quiet by default, and off with the "Diary sounds" setting.
 */
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
const KEY = "sfx";

export const sfxOn = () => { try { return localStorage.getItem(KEY) !== "off"; } catch { return true; } };
export const setSfx = (on: boolean) => { try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* fine */ } };

function audio() {
  if (typeof window === "undefined" || !sfxOn()) return null;
  try {
    ctx = ctx || new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    if (!noise) {
      // brown-ish noise: softer than white noise, more like paper than hiss
      noise = ctx.createBuffer(1, ctx.sampleRate * 1.2, ctx.sampleRate);
      const d = noise.getChannelData(0); let last = 0;
      for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.06 * w) / 1.06; d[i] = last * 3.2; }
    }
    return ctx;
  } catch { return null; }
}

function burst(a: AudioContext, at: number, dur: number, f0: number, f1: number, peak: number, q = 0.9) {
  const src = a.createBufferSource(); src.buffer = noise; src.playbackRate.value = 0.9 + Math.random() * 0.25;
  const bp = a.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = q;
  bp.frequency.setValueAtTime(f0, at); bp.frequency.exponentialRampToValueAtTime(f1, at + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(bp).connect(g).connect(a.destination);
  src.start(at, Math.random() * 0.4, dur + 0.05);
}

/** The book sliding across a desk. `speed` 0–1 makes it a touch louder and brighter. */
export function playSlide(speed = 0.5) {
  const a = audio(); if (!a) return;
  const s = Math.max(0.2, Math.min(1, speed)), t = a.currentTime;
  burst(a, t, 0.32 + 0.12 * (1 - s), 380 + 260 * s, 220, 0.05 + 0.05 * s, 0.6);
}

/** A page turning: the lift, the whoosh across, and the soft slap as it lands. */
export function playFlip() {
  const a = audio(); if (!a) return;
  const t = a.currentTime;
  burst(a, t, 0.09, 2600, 1800, 0.05, 1.4);          // the edge lifting off
  burst(a, t + 0.06, 0.42, 1500, 600, 0.11, 0.7);    // the sweep through the air
  burst(a, t + 0.5, 0.12, 900, 300, 0.08, 1.1);      // landing on the other side
}

/** A little lamp switch: a click, a touch brighter when it goes on. */
export function playClick(on = true) {
  const a = audio(); if (!a) return;
  const t = a.currentTime;
  burst(a, t, 0.035, on ? 4200 : 3000, on ? 3000 : 2200, 0.12, 2.5);
  burst(a, t + 0.05, 0.04, on ? 2400 : 1800, 1500, 0.06, 2.2);
}
