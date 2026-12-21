"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getSetting, setSetting } from "./db";
import { expiredTrash, readTrash, withoutTrash, type Trash } from "./trash-rules";

/**
 * Putting trackers away and deleting their pages.
 * - Put away: a tracker taken out of the room (Settings → Trackers). Its pages stay, untouched; add it back anytime.
 * - Recently deleted: pages the person chose to delete. Hidden everywhere at once, restorable for 30 days, then erased
 *   on every device and in the cloud (the device does it on start; the notify function does it for the cloud).
 */
const KEY = "trash";
export const getTrash = async () => readTrash(await getSetting<unknown>(KEY, null));
const saveTrash = (t: Trash) => setSetting(KEY, t);

export function useTrash(): Trash | undefined {
  return useLiveQuery(async () => readTrash((await db.settings.get(KEY))?.value ?? null), []);
}

/** How much a tracker holds: its entries (for Deen, prayer days too) and photos. */
export async function sizeOf(tracker: string): Promise<{ n: number; photos: number }> {
  const all = db.items.where("[tracker+kind]").between([tracker, ""], [tracker, "\uffff"]);
  const [n, photos] = await Promise.all([all.clone().count(), all.clone().filter(i => !!i.blob).count()]);
  const days = tracker === "deen" ? await db.salah.filter(d => Object.keys(d.p ?? {}).length > 0 || Object.values(d.x ?? {}).some(Boolean) || !!d.period).count() : 0;
  return { n: n + days, photos };
}

/** Trackers that are out of the room (not picked) but still have pages, with their size. Undefined while loading. */
export function usePutAway(picked: string[]) {
  const key = picked.join(",");
  return useLiveQuery(async () => {
    const trash = await getTrash();
    const keys = (await db.items.orderBy("[tracker+kind]").uniqueKeys()) as unknown as [string, string][];
    const ids = new Set(keys.map(k => k[0]));
    if (await db.salah.count()) ids.add("deen");
    const out: { id: string; n: number; photos: number }[] = [];
    for (const id of ids) {
      if (!id || picked.includes(id) || trash[id]) continue;
      const s = await sizeOf(id);
      if (s.n) out.push({ id, ...s });
    }
    return out;
  }, [key]);
}

/** Move a put-away tracker's pages to Recently deleted. */
export async function trashTracker(tracker: string) {
  const { n } = await sizeOf(tracker);
  await saveTrash({ ...(await getTrash()), [tracker]: { at: Date.now(), n } });
}
/** Take a tracker out of Recently deleted (its pages were never touched). */
export async function restoreTracker(tracker: string) {
  const t = await getTrash();
  if (t[tracker]) await saveTrash(withoutTrash(t, [tracker]));
}

/** Erase what has waited 30 days. Each deletion is remembered so it reaches the cloud and other devices. */
export async function purgeTrash(now = Date.now()) {
  const t = await getTrash();
  const gone = expiredTrash(t, now);
  if (!gone.length) return 0;
  let erased = 0;
  await db.transaction("rw", [db.items, db.tombstones, db.salah, db.settings], async () => {
    for (const tracker of gone) {
      const ids = (await db.items.where("[tracker+kind]").between([tracker, ""], [tracker, "\uffff"]).primaryKeys()) as string[];
      await db.items.bulkDelete(ids);
      await db.tombstones.bulkPut(ids.map(id => ({ id, at: now })));
      erased += ids.length;
      // prayer days have no deletion record; emptying them carries the erase to the cloud and other devices
      if (tracker === "deen") await db.salah.toCollection().modify(d => { d.p = {}; d.x = {}; delete d.period; });
      await db.settings.where("key").startsWith(`${tracker}:`).delete();
    }
    await saveTrash(withoutTrash(await getTrash(), gone));
  });
  return erased;
}
