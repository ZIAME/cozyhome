"use client";
import { useCallback } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, setSetting } from "./db";
import { readNotify, type NotifyPrefs } from "./notify-rules";

/** The person's notification choices (synced setting "notify"). */
export function useNotifyPrefs() {
  const raw = useLiveQuery(async () => (await db.settings.get("notify"))?.value ?? null, []);
  const prefs = readNotify(raw);
  const save = useCallback((p: NotifyPrefs) => setSetting("notify", p), []);
  return { prefs, save, loaded: raw !== undefined };
}
