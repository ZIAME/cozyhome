/**
 * Your own photos in the room's empty picture frames. Each is a record (tracker "room", kind "frame") holding the
 * spot id and the photo, so it syncs and backs up like any other photo.
 */
import { useEffect, useMemo } from "react";
import { addItem, removeItem, updateItem, useItems } from "./items";
import { preparePhoto } from "./photo";
import type { Item } from "./db";

export const FRAME_TRACKER = "room";

/** spot id → its frame record. */
export function useFrames() {
  const all = useItems(FRAME_TRACKER, "frame");
  return useMemo(() => {
    const m: Record<string, Item> = {};
    for (const it of all ?? []) if (it.blob && typeof it.f.spot === "string") m[it.f.spot] = it;
    return m;
  }, [all]);
}

/** spot id → a URL for its photo, for drawing in the room. */
export function useFrameUrls(frames: Record<string, Item>) {
  const urls = useMemo(() => {
    const m: Record<string, string> = {};
    for (const [spot, it] of Object.entries(frames)) m[spot] = URL.createObjectURL(it.blob!);
    return m;
  }, [frames]);
  useEffect(() => () => Object.values(urls).forEach(u => URL.revokeObjectURL(u)), [urls]);
  return urls;
}

export async function setFramePhoto(spot: string, file: File, current?: Item) {
  const { blob } = await preparePhoto(file);
  if (current) await updateItem(current.id, {}, { blob });
  else await addItem(FRAME_TRACKER, "frame", { spot }, { blob });
}
export const removeFramePhoto = (it: Item) => removeItem(it.id);
