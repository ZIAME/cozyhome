import { describe, expect, it } from "vitest";
import { CABIN } from "./themes/cabin";
import { STARTER_SETS, TRACKER, TRACKERS, toggleRole } from "./catalogue";
import { ROOM_CAP, applyPicks, canPlace, clearSpot, defaultLayout, inDrawer, inRoom, nativeLayout, normalize, pick, place, spotOf, unpick, type Layout } from "./layout";

const T = CABIN;
const ok = (r: ReturnType<typeof place>) => { if (!r.ok) throw new Error(r.error); return r.layout; };

describe("the default room", () => {
  const l = defaultLayout(T);
  it("is the prototype's room", () => {
    expect(l.spots["rug"]).toEqual({ tracker: "deen", tab: "salah" });
    expect(l.spots["screen-mid"]).toEqual({ tracker: "content" });
    expect(l.spots["frame-a"]).toBeUndefined();
    expect(inRoom(l).sort()).toEqual(["content", "deen", "design", "hobbies", "journal", "planner", "today"]);
    expect(inDrawer(l)).toEqual([]);
  });
  it("counts Deen once though it sits on three spots", () => expect(inRoom(l).filter(t => t === "deen")).toHaveLength(1));
});

describe("placing trackers", () => {
  it("puts a new tracker on an empty spot and picks it", () => {
    const l = ok(place(defaultLayout(T), T, "frame-a", { tracker: "mood" }));
    expect(l.spots["frame-a"]).toEqual({ tracker: "mood" });
    expect(l.picked).toContain("mood");
  });
  it("sends the replaced tracker to the drawer", () => {
    const l = ok(place(defaultLayout(T), T, "table", { tracker: "gratitude" }));
    expect(inDrawer(l)).toEqual(["journal"]);
  });
  it("keeps a tracker in the room while it has another spot", () => {
    const l = ok(place(defaultLayout(T), T, "rug", { tracker: "fitness" }));
    expect(inRoom(l)).toContain("deen");
    expect(inDrawer(l)).toEqual([]);
  });
  it("stops at the cap", () => {
    let l = ok(place(defaultLayout(T), T, "frame-a", { tracker: "mood" })); // 8 trackers
    expect(inRoom(l)).toHaveLength(ROOM_CAP);
    expect(place(l, T, "frame-b", { tracker: "habits" })).toEqual({ ok: false, error: "room-full" });
    expect(canPlace(l, "frame-b", "deen")).toBe(true);           // already in the room
    l = ok(place(l, T, "table", { tracker: "habits" }));            // swapping journal out frees a place
    expect(inRoom(l)).toHaveLength(ROOM_CAP);
    expect(inDrawer(l)).toEqual(["journal"]);
  });
  it("refuses unknown spots, unknown trackers, always-on trackers and bad tabs", () => {
    const l = defaultLayout(T);
    expect(place(l, T, "ceiling", { tracker: "mood" })).toEqual({ ok: false, error: "unknown-spot" });
    expect(place(l, T, "table", { tracker: "nope" })).toEqual({ ok: false, error: "unknown-tracker" });
    expect(place(l, T, "table", { tracker: "focus" })).toEqual({ ok: false, error: "always-on" });
    expect(place(l, T, "table", { tracker: "deen", tab: "fiqh" })).toEqual({ ok: false, error: "bad-tab" });
  });
});

describe("drawer", () => {
  it("clearing a spot moves its tracker to the drawer", () => {
    const l = clearSpot(defaultLayout(T), "table");
    expect(inDrawer(l)).toEqual(["journal"]);
  });
  it("pick adds to the drawer, unpick removes everywhere", () => {
    let l = pick(defaultLayout(T), "reading");
    expect(inDrawer(l)).toEqual(["reading"]);
    l = unpick(l, "deen");
    expect(Object.values(l.spots).some(p => p.tracker === "deen")).toBe(false);
    expect(l.picked).not.toContain("deen");
  });
  it("finds the spot for a tab", () => {
    expect(spotOf(defaultLayout(T), "deen", "quran")).toBe("rug-book");
    expect(spotOf(defaultLayout(T), "deen")).toBe("wall-shelf");
    expect(spotOf(defaultLayout(T), "mood")).toBeNull();
  });
});

describe("normalize", () => {
  it("falls back to the default room for missing or broken data", () => {
    expect(normalize(undefined, T)).toEqual(defaultLayout(T));
    expect(normalize({ v: 9 }, T)).toEqual(defaultLayout(T));
  });
  it("drops unknown spots, trackers and tabs, and keeps the cap", () => {
    const raw = {
      v: 1, theme: "cabin", picked: ["journal", "ghost", "focus"],
      spots: {
        attic: { tracker: "journal" }, table: { tracker: "journal", tab: "fiqh" }, rug: { tracker: "ghost" },
        "screen-left": { tracker: "mood" }, "screen-mid": { tracker: "habits" }, "screen-right": { tracker: "work" },
        "frame-a": { tracker: "code" }, "frame-b": { tracker: "writer" }, "wall-left": { tracker: "study" },
        "wall-shelf": { tracker: "reading" }, "cube-shelf": { tracker: "fitness" }, "rug-book": { tracker: "gratitude" },
      },
    };
    const l = normalize(raw, T);
    expect(l.spots["table"]).toEqual({ tracker: "journal" });
    expect(l.spots["rug"]).toBeUndefined();
    expect("attic" in l.spots).toBe(false);
    expect(inRoom(l)).toHaveLength(ROOM_CAP);
    expect(l.picked).not.toContain("ghost");
    expect(l.picked).not.toContain("focus");
    expect(inDrawer(l).length).toBe(2); // the two that didn't fit
  });
  it("keeps a valid layout as it is", () => {
    const l: Layout = ok(place(pick(defaultLayout(T), "reading"), T, "frame-b", { tracker: "mood" }));
    expect(normalize(JSON.parse(JSON.stringify(l)), T)).toEqual(l);
  });
});

describe("the cabin theme", () => {
  it("has a group in the art for every spot, with a place for other trackers' objects", () => {
    for (const s of T.spots) {
      expect(T.art, s.id).toContain(`class="spot${s.kind === "screen" ? " screen" : ""}" data-spot="${s.id}"`);
      expect(T.art, s.id).toMatch(new RegExp(`class="(scr-ui )?alt" data-spot="${s.id}"`));
      if (s.native || s.decor) expect(T.art, s.id).toContain(`class="native" data-spot="${s.id}"`);
    }
    for (const f of T.fixed) expect(T.art).toContain(`data-spot="${f.id}"`);
  });
  it("only names real trackers and tabs", () => {
    for (const s of T.spots) if (s.native) {
      const t = TRACKER[s.native.tracker];
      expect(t, s.id).toBeDefined();
      if (s.native.tab) expect(t.tabs.map(x => x.id)).toContain(s.native.tab);
    }
    expect(nativeLayout(T).picked.length).toBeLessThanOrEqual(ROOM_CAP);
  });
  it("has no Fiqh section anywhere", () => {
    expect(TRACKERS.flatMap(t => t.tabs.map(x => x.id + x.label)).join(" ").toLowerCase()).not.toContain("fiqh");
  });
});

describe("roles", () => {
  const tap = (ids: string[]) => ids.reduce((r, id) => toggleRole(r.picked, r.chosen, id), { picked: [] as string[], chosen: [] as string[] });
  it("are single roles, combined by picking several", () => {
    expect(STARTER_SETS.map(r => r.label)).not.toContain("Muslim creative");
    const both = tap(["muslim", "corporate"]);
    expect(both.picked).toEqual(expect.arrayContaining(["deen", "work"]));
    expect(both.chosen).toEqual(["muslim", "corporate"]); // Home & family isn't chosen just because it's covered
  });
  it("taking a role off keeps the trackers another chosen role still uses", () => {
    const off = tap(["muslim", "corporate", "muslim"]);
    expect(off.picked).not.toContain("deen");
    expect(off.picked).toContain("habits"); // corporate uses it too
    expect(off.chosen).toEqual(["corporate"]);
  });
  it("only names trackers that exist", () => {
    for (const r of STARTER_SETS) for (const id of r.trackers) expect(TRACKER[id]).toBeDefined();
  });
});

describe("applyPicks (setting the room up)", () => {
  const empty = { v: 1 as const, theme: "cabin", picked: [], spots: {} };
  it("gives the prototype's room for its original picks", () => {
    const l = applyPicks(empty, T, ["deen", "journal", "design", "content", "planner", "hobbies", "today"]);
    expect(l.spots["rug"]).toEqual({ tracker: "deen", tab: "salah" });
    expect(l.spots["rug-book"]).toEqual({ tracker: "deen", tab: "quran" });
    expect(l.spots["wall-shelf"]).toEqual({ tracker: "deen", tab: "library" });
    expect(l.spots["table"]).toEqual({ tracker: "journal" });
    expect(Object.values(l.spots).filter(p => p.tracker.match(/design|content|today/)).length).toBe(3);
    expect(["screen-left", "screen-mid", "screen-right"].every(s => l.spots[s])).toBe(true);
  });
  it("puts trackers on spots that suit them", () => {
    const l = applyPicks(empty, T, ["study", "habits", "reading", "fitness"]);
    expect(T.spots.find(s => s.id === spotOf(l, "study"))!.kind).toBe("screen");
    expect(T.spots.find(s => s.id === spotOf(l, "habits"))!.kind).toBe("wall");
    expect(T.spots.find(s => s.id === spotOf(l, "reading"))!.kind).toBe("shelf");
    expect(T.spots.find(s => s.id === spotOf(l, "fitness"))!.kind).toBe("floor");
  });
  it("sends trackers past the cap to the drawer, in pick order", () => {
    const all = TRACKERS.filter(t => !t.always).map(t => t.id);
    const l = applyPicks(empty, T, all);
    expect(inRoom(l)).toHaveLength(ROOM_CAP);
    expect(inDrawer(l)).toEqual(all.slice(ROOM_CAP));
  });
  it("keeps what's already placed and drops what's unpicked", () => {
    const before = ok(place(defaultLayout(T), T, "frame-a", { tracker: "mood" }));
    const l = applyPicks(before, T, ["mood", "deen", "reading"]);
    expect(l.spots["frame-a"]).toEqual({ tracker: "mood" });
    expect(l.spots["rug"]).toEqual({ tracker: "deen", tab: "salah" });
    expect(inRoom(l).sort()).toEqual(["deen", "mood", "reading"]);
    expect(T.spots.find(s => s.id === spotOf(l, "reading"))!.kind).toBe("surface"); // no free shelf left: a book on the pouf
  });
  it("ignores always-on and unknown trackers", () => {
    expect(applyPicks(empty, T, ["focus", "nope"]).picked).toEqual([]);
  });
});

describe("objects drawn later (the idea jar)", () => {
  const saved = (spots: Layout["spots"], extra: Partial<Layout> = {}) => ({ v: 1, theme: "cabin", picked: [...new Set(Object.values(spots).map(p => p.tracker))], spots, ...extra });
  it("a saved room with Hobbies gets the jar once", () => {
    const l = normalize(saved({ "cube-shelf": { tracker: "hobbies" } }), T);
    expect(l.spots["drawers"]).toEqual({ tracker: "hobbies", tab: "ideas" });
    expect(l.added).toContain("drawers");
  });
  it("not without Hobbies, and not again once emptied", () => {
    expect(normalize(saved({ "table": { tracker: "journal" } }), T).spots["drawers"]).toBeUndefined();
    expect(normalize(saved({ "cube-shelf": { tracker: "hobbies" } }, { added: ["drawers"] }), T).spots["drawers"]).toBeUndefined();
  });
  it("keeps whatever the person put on the drawers", () => {
    expect(normalize(saved({ "cube-shelf": { tracker: "hobbies" }, drawers: { tracker: "mood" } }), T).spots["drawers"]).toEqual({ tracker: "mood" });
  });
  it("new rooms and picking Hobbies later include it", () => {
    expect(defaultLayout(T).spots["drawers"]).toEqual({ tracker: "hobbies", tab: "ideas" });
    const l = applyPicks(applyPicks(defaultLayout(T), T, ["deen"]), T, ["deen", "hobbies"]);
    expect(l.spots["drawers"]).toEqual({ tracker: "hobbies", tab: "ideas" });
  });
});
