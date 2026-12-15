"use client";
import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, setSetting, type SalahDay } from "./db";
import { addItem, str, updateItem, useItems } from "./items";
import { FALLBACK, useProfile } from "./profile";
import { useClock } from "@/hooks/useClock";
import { FIVE } from "./prayer";
import { addDays } from "./dates";
import { owedList, salahDays, stateOf, type Break } from "./salah";

/** Breaks (excused days) are items, so they sync like everything else. */
export function useBreaks(): Break[] {
  const it = useItems("deen", "break");
  return useMemo(() => (it ?? []).map(b => ({ id: b.id, start: str(b.f.start), end: str(b.f.end) || undefined, from: str(b.f.from) || undefined, to: str(b.f.to) || undefined }))
    .filter(b => b.start).sort((a, b) => a.start.localeCompare(b.start)), [it]);
}
export const startBreak = (start: string, from: string) => addItem("deen", "break", { start, from }, { date: start });
export const saveBreak = (b: Break) => b.id && updateItem(b.id, { start: b.start, end: b.end ?? "", from: b.from ?? "", to: b.to ?? "" }, { date: b.start });

/** Qada from before you started using the app, counted by hand. */
const EXTRA = "deen:qadaExtra";
export const useQadaExtra = () => useLiveQuery(async () => Number((await db.settings.get(EXTRA))?.value) || 0, []) ?? 0;
export const setQadaExtra = (n: number) => setSetting(EXTRA, Math.max(0, Math.round(n)));

/** Everything the Salah pages and the home pill need: saved days, breaks, the moment, and what's owed. */
export function useSalahWorld() {
  const { profile } = useProfile();
  const where = profile ?? FALLBACK;
  const { today, min, P } = useClock(where.place, where.prayer);
  const all = useLiveQuery(() => db.salah.toArray(), []);
  const breaks = useBreaks();
  const extra = useQadaExtra();
  const since = profile?.since || today;
  const days = useMemo(() => new Map((all ?? []).map(d => [d.date, d] as [string, SalahDay])), [all]);
  const now = useMemo(() => ({ today, min, P }), [today, min, P]);
  const owed = useMemo(() => owedList(days, breaks, now, since), [days, breaks, now, since]);
  const summary = useMemo(() => salahDays(days, breaks, now), [days, breaks, now]);
  const state = (date: string, k: string) => stateOf(date, k, days.get(date), breaks, now, since);
  return { loaded: !!all, days, breaks, now, since, owed, extra, qada: owed.length + extra, summary, state };
}
export type SalahWorld = ReturnType<typeof useSalahWorld>;

/** Made one up: the oldest owed prayer first (hand-counted older qada before that). */
export async function madeOneUp(w: { owed: { date: string; k: string }[]; extra: number }) {
  if (w.extra > 0) return setQadaExtra(w.extra - 1);
  const o = w.owed[0]; if (!o) return;
  const cur = (await db.salah.get(o.date)) ?? { date: o.date, p: {}, x: {} };
  await db.salah.put({ ...cur, p: { ...cur.p, [o.k]: "qada" } });
}

/** Is the prayer whose time it is now excused (or, between prayers, the whole day)? For the home pill and header. */
export function excusedNow(w: Pick<SalahWorld, "state" | "now">, cur: { name: string; dayOffset: number } | null) {
  if (cur) return w.state(addDays(w.now.today, cur.dayOffset), cur.name) === "excused";
  return FIVE.every(k => w.state(w.now.today, k) === "excused");
}
