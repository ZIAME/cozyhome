import { SURAHS, TOTAL_AYAHS } from "@/data/surahs";
import { DAILY_AYAT, JUZ_START, MUSHAF_PAGES } from "@/data/ayat";
import { addDays, fromYmd, hash } from "./dates";
import { hijriParts } from "./hijri";

/** Ayat before this one (0 for 1:1). */
export function position(s: number, a: number) {
  let n = 0; for (let i = 0; i < s - 1; i++) n += SURAHS[i][3];
  return n + Math.max(0, a - 1);
}
export function juzOf(s: number, a: number) {
  let j = 1; JUZ_START.forEach(([js, ja], i) => { if (s > js || (s === js && a >= ja)) j = i + 1; });
  return j;
}
/** Juz from a mushaf page (604-page Madani: juz 1 is pages 1–21, then about 20 pages each). */
export const juzOfPage = (p: number) => (p < 22 ? 1 : Math.min(30, Math.floor((p - 2) / 20) + 1));

export type Bookmark = { mode: "ayah" | "juz" | "page"; surah: number; ayah: number; juz: number; page: number };
export type QuranBook = { mark: Bookmark; khatams: string[]; ramadanGoal?: boolean };
export const NEW_MARK: Bookmark = { mode: "ayah", surah: 1, ayah: 1, juz: 1, page: 1 };

/** How far through: the juz you're in, and a fraction for the bar. */
export function progressOf(m: Bookmark) {
  if (m.mode === "juz") return { juz: m.juz, frac: (m.juz - 1) / 30 };
  if (m.mode === "page") return { juz: juzOfPage(m.page), frac: m.page / MUSHAF_PAGES };
  return { juz: juzOf(m.surah, m.ayah), frac: position(m.surah, m.ayah) / TOTAL_AYAHS };
}
export const markText = (m: Bookmark) =>
  m.mode === "juz" ? `Para ${m.juz}` : m.mode === "page" ? `Page ${m.page}` : `${SURAHS[m.surah - 1][0]} ${m.ayah}`;

/** The ayah (or short passage) of the day, from the hand-picked list. */
export function ayahOfDay(day: string): { s: number; a: number; b: number } {
  const [s, a, b] = DAILY_AYAT[hash("ayah:" + day) % DAILY_AYAT.length];
  return { s, a, b: b ?? a };
}

/** The next Eid al-Fitr (1 Shawwal) on or after `from`, and whether it's Ramadan now. */
export function ramadan(from: string) {
  const h = hijriParts(fromYmd(from));
  let d = from;
  for (let i = 0; i < 400; i++, d = addDays(d, 1)) { const x = hijriParts(fromYmd(d)); if (x.m === 10 && x.d === 1) break; }
  let start = d; for (let i = 0; i < 31; i++) { const p = addDays(start, -1); if (hijriParts(fromYmd(p)).m !== 9) break; start = p; }
  return { inRamadan: h.m === 9, eid: d, start };
}
