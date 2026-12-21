/**
 * Recently deleted: a tracker whose pages the person deleted waits here for 30 days, then is erased everywhere.
 * Saved in the synced settings table (key "trash"), so every device and the server agree on the clock.
 * Shared word for word by the app and the Supabase function notify (scripts/build-push-function.mjs).
 * No runtime imports on purpose.
 */
export const TRASH_DAYS = 30;
const DAY = 86400000;

/** tracker id → when it was deleted (ms) and how many entries it held then. */
export type Trash = Record<string, { at: number; n: number }>;

export function readTrash(raw: unknown): Trash {
  const out: Trash = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const e = v as { at?: unknown; n?: unknown } | null;
    if (e && typeof e.at === "number" && Number.isFinite(e.at)) out[k] = { at: e.at, n: typeof e.n === "number" ? e.n : 0 };
  }
  return out;
}
/** When a deleted tracker's pages are erased for good (ms). */
export const goneAt = (at: number) => at + TRASH_DAYS * DAY;
/** The trackers whose 30 days are up. */
export const expiredTrash = (t: Trash, now: number) => Object.keys(t).filter(k => goneAt(t[k].at) <= now);
/** The bin without these trackers. */
export const withoutTrash = (t: Trash, ids: string[]): Trash => Object.fromEntries(Object.entries(t).filter(([k]) => !ids.includes(k)));
