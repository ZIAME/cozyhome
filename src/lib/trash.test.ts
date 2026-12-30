import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "./db";
import { addItem } from "./items";
import { deleteTrackerNow, getTrash, purgeTrash, restoreTracker, sizeOf, trashTracker } from "./trash";
import { expiredTrash, goneAt, readTrash, withoutTrash } from "./trash-rules";
import { FRESH, MemoryRemote, syncOnce } from "./sync/engine";

const DAY = 86400000;
beforeEach(() => Promise.all([db.items.clear(), db.salah.clear(), db.settings.clear(), db.tombstones.clear()]));

describe("30-day rule", () => {
  it("reads only sane entries and expires after 30 days", () => {
    const t = readTrash({ journal: { at: 0, n: 3 }, bad: { at: "x" }, habits: { at: 10 * DAY } });
    expect(Object.keys(t)).toEqual(["journal", "habits"]);
    expect(goneAt(0)).toBe(30 * DAY);
    expect(expiredTrash(t, 30 * DAY - 1)).toEqual([]);
    expect(expiredTrash(t, 30 * DAY)).toEqual(["journal"]);
    expect(Object.keys(withoutTrash(t, ["journal"]))).toEqual(["habits"]);
  });
});

describe("put away and delete", () => {
  it("counts entries and photos, and Deen's prayer days", async () => {
    await addItem("journal", "entry", { text: "a" }, { date: "2026-01-01" });
    await addItem("journal", "photo", {}, { blob: new Blob(["x"]) });
    await db.salah.put({ date: "2026-01-01", p: { Fajr: "ontime" }, x: {} });
    await db.salah.put({ date: "2026-01-02", p: {}, x: {} });
    expect(await sizeOf("journal")).toEqual({ n: 2, photos: 1 });
    expect(await sizeOf("deen")).toEqual({ n: 1, photos: 0 });
  });

  it("deleting only marks; restoring leaves pages untouched", async () => {
    await addItem("journal", "entry", { text: "a" });
    await trashTracker("journal");
    expect((await getTrash()).journal.n).toBe(1);
    expect(await purgeTrash(Date.now() + 29 * DAY)).toBe(0);
    await restoreTracker("journal");
    expect(await getTrash()).toEqual({});
    expect(await db.items.count()).toBe(1);
  });

  it("after 30 days the pages are erased, and the erase syncs", async () => {
    const remote = new MemoryRemote();
    await addItem("journal", "entry", { text: "secret" });
    await addItem("habits", "habit", { name: "Walk" });
    await db.salah.put({ date: "2026-01-01", p: { Fajr: "ontime" }, x: {} });
    await db.settings.put({ key: "deen:topic", value: { title: "x" } });
    const st = (await syncOnce(remote, FRESH)).state;
    await trashTracker("journal"); await trashTracker("deen");
    expect(await purgeTrash(Date.now() + 31 * DAY)).toBe(1);
    expect((await db.items.toArray()).map(i => i.tracker)).toEqual(["habits"]);
    expect((await db.salah.get("2026-01-01"))!.p).toEqual({});
    expect(await db.settings.get("deen:topic")).toBeUndefined();
    expect(await getTrash()).toEqual({});
    await syncOnce(remote, st);
    expect([...remote.items.values()].filter(r => !r.deleted).map(r => r.tracker)).toEqual(["habits"]);
    expect(remote.salah.get("2026-01-01")!.p).toEqual({});
  });
});

describe("delete for good from the arrange tray", () => {
  it("erases one tracker's pages at once, leaves the rest, and clears it from Recently deleted", async () => {
    await addItem("reading", "book", { title: "Dune" });
    await addItem("habits", "habit", { name: "Walk" });
    await db.settings.put({ key: "reading:goal", value: 12, updated: 1 });
    await trashTracker("reading");
    expect(await deleteTrackerNow("reading", 5)).toBe(1);
    expect((await db.items.toArray()).map(i => i.tracker)).toEqual(["habits"]);
    expect(await db.settings.get("reading:goal")).toBeUndefined();
    expect((await db.tombstones.toArray()).map(t => t.at)).toEqual([5]);
    expect(await getTrash()).toEqual({});
  });
});
