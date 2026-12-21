import type { Theme } from "../theme";
import { CABIN_ART } from "./cabin.art";

/**
 * The cabin: the warm isometric room, redrawn by the owner. Spot positions are measured from art/home.svg
 * (the path ranges for each spot live in scripts/build-cabin.py). The spot ids stay the same as the first drawing
 * so saved layouts carry over ("table" is now the armchair and pouf, "cube-shelf" the window seat).
 */
export const CABIN: Theme = {
  id: "cabin",
  name: "Cabin",
  art: CABIN_ART,
  spots: [
    { id: "screen-left", label: "Desk · left screen", kind: "screen", prop: { kind: "screen" }, box: [283, 179, 46, 29] },
    { id: "screen-mid", label: "Desk · middle screen", kind: "screen", prop: { kind: "screen" }, box: [331, 188, 34, 41] },
    { id: "screen-right", label: "Desk · right screen", kind: "screen", prop: { kind: "screen" }, box: [367, 209, 22, 46] },
    { id: "wall-left", label: "Left wall", kind: "wall", native: { tracker: "planner" },
      prop: { kind: "card", wall: "left", at: [91.5, 160], w: 32, h: 50 }, box: [90, 139, 35, 72] },
    { id: "wall-shelf", label: "Wall shelf", kind: "shelf", native: { tracker: "deen", tab: "library" },
      prop: { kind: "tint" }, box: [321, 126, 69, 84] },
    { id: "frame-a", label: "Back wall · first frame", kind: "wall", decor: true,
      prop: { kind: "card", wall: "right", at: [296.5, 94.5], w: 20, h: 37, inset: true }, box: [293, 89, 27, 59] },
    { id: "frame-b", label: "Back wall · second frame", kind: "wall", decor: true,
      prop: { kind: "card", wall: "right", at: [393.5, 150.5], w: 20, h: 37, inset: true }, box: [390, 145, 28, 59] },
    { id: "table", label: "Armchair & pouf", kind: "surface", native: { tracker: "journal" },
      prop: { kind: "boxes", boxes: [{ at: [156, 309], w: 18, d: 13, h: 3, icon: "top" }] }, box: [70, 259, 123, 97] },
    { id: "rug", label: "Floor", kind: "floor", native: { tracker: "deen", tab: "salah" },
      prop: { kind: "rug", at: [278, 392], w: 112, d: 40 }, box: [211, 352, 134, 79] },
    { id: "rug-book", label: "Floor · Quran stand", kind: "floor", native: { tracker: "deen", tab: "quran" },
      prop: { kind: "boxes", boxes: [{ at: [361, 365], w: 18, d: 13, h: 7, icon: "top" }] }, box: [344, 356, 35, 23] },
    { id: "cube-shelf", label: "Window seat", kind: "surface", native: { tracker: "hobbies" },
      prop: { kind: "boxes", boxes: [{ at: [197, 193], w: 16, d: 12, h: 6, icon: "top" }] }, box: [130, 175, 94, 66] },
    { id: "drawers", label: "Top of the drawers", kind: "surface", native: { tracker: "hobbies", tab: "ideas" }, late: true,
      prop: { kind: "boxes", boxes: [{ at: [276, 170], w: 10, d: 12, h: 7, icon: "right" }] }, box: [269, 154, 14, 20] },
    // empty slot, waiting for its own drawing (see the comment in scripts/build-cabin.py)
    { id: "floor-front", label: "Floor · by the pouf", kind: "floor",
      prop: { kind: "boxes", boxes: [{ at: [150, 384], w: 20, d: 14, h: 12, icon: "right" }] }, box: [132, 362, 38, 34] },
    { id: "floor-lamp", label: "Floor · by the lamp", kind: "floor", native: { tracker: "fitness" }, extra: true,
      prop: { kind: "boxes", boxes: [{ at: [432, 334], w: 20, d: 15, h: 16, icon: "right" }] }, box: [410, 302, 49, 46] },
  ],
  fixed: [
    { id: "clock", tracker: "focus", label: "Wall clock" },
    { id: "gift", tracker: "surprise", label: "Gift box" },
  ],
  nameplate: { w: 13, h: 28.5, colour: "#FBF1E1" },
  // TODO before launch: the cabin started from a stock vector. Confirm its commercial licence and credit it here,
  // or replace it with the owner's redraw (brief: "Art licence → Redraw").
  credit: "Room illustration adapted from a licensed stock vector, recoloured and animated for Cozy Home.",
};
