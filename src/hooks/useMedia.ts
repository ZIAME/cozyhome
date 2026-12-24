"use client";
import { useEffect, useState } from "react";
export function useMedia(query: string) {
  const [m, setM] = useState(false);
  useEffect(() => {
    const mq = matchMedia(query);
    const on = () => setM(mq.matches);
    on();
    // Safari before 14 (older iPads) only has addListener on media queries
    if (mq.addEventListener) { mq.addEventListener("change", on); return () => mq.removeEventListener("change", on); }
    mq.addListener(on); return () => mq.removeListener(on);
  }, [query]);
  return m;
}

/** Phones, upright or sideways (a sideways phone is wide but short, with a touch screen). */
export const PHONE = "(max-width:760px), (orientation:landscape) and (max-height:540px) and (pointer:coarse)";

/** Where the room zooms by pinching: phones, and any touch screen (tablets like the iPad). */
export const TOUCH_ZOOM = `${PHONE}, (pointer:coarse)`;
