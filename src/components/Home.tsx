"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useClock } from "@/hooks/useClock";
import { useFocus, mmss } from "@/hooks/useFocus";
import { skyAt } from "@/lib/sky";
import { currentPrayer, nextPrayer, FIVE } from "@/lib/prayer";
import { addDays, fmtMin, todayStr } from "@/lib/dates";
import { addItem } from "@/lib/items";
import { db } from "@/lib/db";
import { demoDay, isPrayed, togglePrayed } from "@/lib/salah";
import { SURPRISES, TRACKER } from "@/room/catalogue";
import { applyPicks, clearSpot, inDrawer, inRoom, place, spotOf, unpick, type Placement } from "@/room/layout";
import { FALLBACK, useProfile } from "@/lib/profile";
import { useNextTask, type NextTask } from "@/lib/due";
import { useLayout } from "@/room/useLayout";
import { purgeTrash, restoreTracker } from "@/lib/trash";
import { Sky } from "./Sky";
import { Room } from "./Room";
import { Header } from "./Header";
import { Pills } from "./Pills";
import { Diary } from "./Diary";
import { Sheet } from "./Sheet";
import { TimePreview } from "./TimePreview";
import { ArrangeBar, ArrangeIcon, DrawerSheet, SpotSheet } from "./Arrange";
import { ArrangeTray } from "./ArrangeTray";
import { Onboarding, type OnboardResult } from "./Onboarding";
import { Welcome } from "./Welcome";
import { BackupSheet } from "./Backup";
import { clearNotice, useAutoSync, useSyncStatus } from "@/lib/sync";
import { useTopicOfDay } from "@/lib/topic";
import { askPersistence } from "@/lib/backup";
import { useApplyDisplay, useDisplay } from "@/lib/display";
import { SettingsSheet } from "./Settings";
import { FrameSheet } from "./FrameSheet";
import { useFrameUrls, useFrames } from "@/lib/frames";
import { moveOldIdeas, useJarIdeas } from "@/lib/ideajar";
import { IdeaJarSheet } from "./IdeaJarSheet";
import { DrawerIcon } from "./Icons";
import { excusedNow, useSalahWorld } from "@/lib/salah-live";

export function Home() {
  const { loaded: profileLoaded, profile, save: saveProfile } = useProfile();
  const where = profile ?? FALLBACK;
  const clock = useClock(where.place, where.prayer);
  const { P, min, today } = clock;
  const [toast, setToast] = useState("");
  const focus = useFocus((task, seconds) => {
    showToast(`Focus done${task ? ": " + task : ""}. Take a little break ☕`);
    addItem("focus", "session", { minutes: Math.round(seconds / 60), task }, { date: todayStr() });
  });
  const sky = useMemo(() => skyAt(P, min), [P, min]);
  const cur = currentPrayer(P, min);
  const curDate = cur ? addDays(today, cur.dayOffset) : today;
  const { theme, layout, save, loaded } = useLayout();
  const hasDeen = layout.picked.includes("deen");

  const savedToday = useLiveQuery(() => db.salah.get(today), [today]);
  const savedCur = useLiveQuery(() => db.salah.get(curDate), [curDate]);
  const todayDay = savedToday ?? demoDay(today, P);
  const curDay = savedCur ?? demoDay(curDate, P);
  const prayedDots = useMemo(() => FIVE.map(k => isPrayed(todayDay.p[k])), [todayDay]);
  const salahWorld = useSalahWorld();
  const excused = hasDeen && excusedNow(salahWorld, cur);

  const [diaryTarget, setDiaryTarget] = useState<{ sec: string; tab?: string } | null>(null);
  const [sheet, setSheet] = useState<"focus" | "surprise" | null>(null);
  const [surprise, setSurprise] = useState(SURPRISES[0]);
  const [zoom, setZoom] = useState<{ spot: string; fade: boolean } | null>(null);
  const [arranging, setArranging] = useState(false);
  const [spotSheet, setSpotSheet] = useState<string | null>(null);
  /** A tracker from the arrange tray waiting for a tap on a spot. */
  const [placing, setPlacing] = useState<string | null>(null);
  useEffect(() => { if (!arranging) setPlacing(null); }, [arranging]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<false | number>(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [display] = useDisplay();
  useApplyDisplay(display);
  useAutoSync();
  const syncStatus = useSyncStatus();
  const [topic] = useTopicOfDay();
  const ideas = useJarIdeas();
  const [jarOpen, setJarOpen] = useState(false);
  // ideas from the old Hobbies → Idea jar page move into the jar (also when a sync brings some down)
  useEffect(() => { void moveOldIdeas(); }, [syncStatus.last]);
  useEffect(() => { if (syncStatus.notice) { showToast(syncStatus.notice); clearNotice(); } }, [syncStatus.notice]);
  const [reveal, setReveal] = useState(false);
  const onboarding = profileLoaded && (!profile || editing !== false);
  const ready = profileLoaded && loaded && !!profile;
  // once a day, the first time the room opens: today's research topic (people who use Deen)
  useEffect(() => {
    if (!ready || !hasDeen || reveal || onboarding) return;
    const key = "cozy-topic-nudge", day = today;
    try { if (localStorage.getItem(key) === day) return; } catch { return; }
    const t = setTimeout(() => {
      showToast(`Today’s research topic: ${topic.title}. It’s waiting in Learn.`);
      try { localStorage.setItem(key, day); } catch { /* private mode */ }
    }, 2500);
    return () => clearTimeout(t);
  }, [ready, hasDeen, reveal, onboarding, today, topic.title]);

  // erase trackers that have waited 30 days in Recently deleted (on start, then hourly while open)
  useEffect(() => {
    if (!ready) return;
    const run = () => { purgeTrash().catch(() => {}); };
    run(); const id = setInterval(run, 3600000);
    return () => clearInterval(id);
  }, [ready]);

  /** Save onboarding (or edited details), set the room up for the picks, and let the room build itself the first time. */
  const finishOnboarding = useCallback(({ profile: p, picked, auto }: OnboardResult & { auto?: boolean }) => {
    const first = !profile;
    saveProfile(p);
    save(applyPicks(layout, theme, picked));
    for (const id of picked) restoreTracker(id).catch(() => {}); // picking a deleted tracker again brings its pages back
    setEditing(false);
    if (first) {
      askPersistence().catch(() => {}); setReveal(true); setTimeout(() => setReveal(false), 4200);
      setTimeout(() => showToast(auto
        ? `Welcome, ${p.name}. There was no saved room on this account, so here’s a fresh one. Change your place or trackers in Settings.`
        : `Welcome home, ${p.name} ✨`), 1900);
    }
  }, [profile, saveProfile, save, layout, theme]);

  function showToast(msg: string) { setToast(msg); }
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), Math.max(4200, toast.length * 70)); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { document.body.classList.toggle("dark", sky.d > 0.5); }, [sky.d]);
  useEffect(() => {
    if (!arranging) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setArranging(false); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [arranging]);

  /** Open a tracker's diary, zooming toward its object if it's in the room. */
  const openTracker = useCallback((tracker: string, tab?: string, fromSpot?: string | null) => {
    if (!TRACKER[tracker]?.tabs.length) return;
    const spot = fromSpot ?? spotOf(layout, tracker, tab);
    if (spot) setZoom({ spot, fade: false });
    setDiaryTarget({ sec: tracker, tab });
  }, [layout]);

  // ?open=tracker/tab opens a diary page directly (app shortcuts, links)
  useEffect(() => {
    if (!ready) return;
    const o = new URLSearchParams(location.search).get("open");
    if (!o) return;
    const [t, tab] = o.split("/");
    if (TRACKER[t]?.tabs.length) setDiaryTarget({ sec: t, tab });
    history.replaceState(null, "", location.pathname);
  }, [ready]);

  const frames = useFrames();
  const frameUrls = useFrameUrls(frames);
  const [frameSpot, setFrameSpot] = useState<string | null>(null);
  const enter = useCallback((spot: string) => {
    if (arranging) {
      if (!theme.spots.some(s => s.id === spot)) return;
      if (placing) { bringBack(spot, placing); setPlacing(null); } else setSpotSheet(spot);
      return;
    }
    if (!layout.spots[spot] && theme.spots.find(s => s.id === spot)?.decor) { setFrameSpot(spot); return; }
    const fixed = theme.fixed.find(f => f.id === spot);
    if (fixed) {
      if (fixed.tracker === "ideajar") { setJarOpen(true); return; }
      setZoom({ spot, fade: true });
      if (fixed.tracker === "surprise") setSurprise(SURPRISES[Math.floor(Math.random() * SURPRISES.length)]);
      setTimeout(() => setSheet(fixed.tracker === "surprise" ? "surprise" : "focus"), 420);
      return;
    }
    const p = layout.spots[spot];
    if (p) openTracker(p.tracker, p.tab, spot);
  }, [arranging, theme, layout, openTracker, placing]); // eslint-disable-line react-hooks/exhaustive-deps
  const closeFrame = useCallback(() => setFrameSpot(null), []);
  const closeJar = useCallback(() => setJarOpen(false), []);
  const leave = useCallback(() => { setZoom(null); setSheet(null); setDiaryTarget(null); }, []);

  const label = useCallback((spot: string) => {
    const fixed = theme.fixed.find(f => f.id === spot);
    if (fixed) {
      const t = TRACKER[fixed.tracker];
      const nIdeas = (ideas ?? []).length;
      if (fixed.tracker === "ideajar") return { title: t.title, sub: nIdeas ? `${nIdeas} idea${nIdeas === 1 ? "" : "s"} inside · today’s idea` : "Today’s idea · drop your own in" };
      const sub = fixed.tracker !== "focus" ? t.sub
        : focus.running ? `${mmss(focus.left())} left${focus.task ? " · " + focus.task : ""}` : focus.paused ? `Paused · ${mmss(focus.left())} left` : t.sub;
      return { title: t.title, sub };
    }
    const S = theme.spots.find(s => s.id === spot), p = layout.spots[spot], t = p && TRACKER[p.tracker];
    if (arranging) return { title: S?.label ?? spot, sub: t ? t.title : "Empty · tap to choose" };
    if (!t && S?.decor) return { title: "Picture frame", sub: frames[spot] ? "Tap to change your photo" : "Tap to add your own photo" };
    if (!t) return { title: S?.label ?? spot, sub: "" };
    const tab = t.tabs.find(x => x.id === p.tab);
    const count = prayedDots.filter(Boolean).length, n = nextPrayer(P, min);
    const subs: Record<string, string> = {
      "deen/salah": excused ? "Break days" : `${count} of 5 prayed today`, "deen/quran": "Ayah of the day", "deen/library": `Today: ${topic.title}`,
      journal: "Write a little", planner: "Today & this week", hobbies: "Idea jar, experiments, inspiration",
      design: "Work board & projects", content: "Ideas → drafts → posted", today: hasDeen ? `Next prayer: ${n.name} at ${fmtMin(n.at)}` : t.sub,
    };
    return { title: tab ? `${t.title} · ${tab.label}` : t.title, sub: subs[`${t.id}/${tab?.id}`] ?? subs[t.id] ?? t.sub };
  }, [theme, layout, arranging, prayedDots, P, min, focus, hasDeen, excused, topic.title, ideas, frames]);

  const placeOn = useCallback((spot: string, p: Placement) => {
    const r = place(layout, theme, spot, p);
    if (r.ok) save(r.layout); else if (r.error === "room-full") showToast("The room is full. Empty a spot first.");
  }, [layout, theme, save]);

  /** Bring a tracker from the arrange tray onto a spot (opening the page that spot was drawn for, if it's its own). */
  function bringBack(spot: string, tracker: string) {
    const S = theme.spots.find(s => s.id === spot);
    const r = place(layout, theme, spot, { tracker, tab: S?.native?.tracker === tracker ? S.native.tab : undefined });
    if (!r.ok) { showToast(r.error === "room-full" ? "The room is full. Drop it on a spot that already has a tracker to swap them." : "That can’t go there."); return; }
    save(r.layout);
    restoreTracker(tracker).catch(() => {});
    showToast(`${TRACKER[tracker].title} is back in the room.`);
  }
  const drawerCount = inDrawer(layout).length;
  const next = useNextTask();
  // the cat sleeps from an hour and a half after Isha until Fajr
  const catNight = min >= P.Isha + 90 || min < P.Fajr;
  const onCat = useCallback((t: NextTask) => {
    if (t) openTracker(t.open[0], t.open[1]);
    else if (layout.picked.includes("planner")) openTracker("planner", "today");
    else setDrawerOpen(true);
  }, [openTracker, layout]);
  return (
    <>
      <Sky sky={sky} P={P} min={min} />
      {profileLoaded && !profile && <Welcome onDone={finishOnboarding} />}
      {editing !== false && profile && <Onboarding key="edit" onDone={finishOnboarding} initial={{ profile, picked: layout.picked }} startStep={editing} onCancel={() => setEditing(false)} />}
      {ready && !(onboarding && editing === false) && <>
      <main>
        <Header P={P} min={min} sky={sky} name={profile.name} showPrayer={hasDeen && !excused} showHijri={hasDeen} />
        {loaded && <Room theme={theme} layout={layout} arranging={arranging} name={profile.name} reveal={reveal} sky={sky} P={P} min={min} prayedDots={prayedDots} focus={focus} label={label} onEnter={enter} frames={frameUrls}
          zoomSpot={zoom?.spot ?? null} zoomFade={!!zoom?.fade} cat={{ next, night: catNight, onOpen: onCat }} />}
        {arranging ? <ArrangeBar layout={layout} onDone={() => setArranging(false)} /> : (
          <Pills P={P} min={min} today={todayDay} curDay={curDay} focus={focus} excused={excused}
            trackers={inRoom(layout)} onOpen={(t, tab) => openTracker(t, tab)}
            onToggle={() => cur && togglePrayed(curDate, cur.name, P)}
            onGo={r => (r === "focus" ? enter("clock") : r === "library" ? openTracker("deen", "library") : openTracker("deen", "salah"))} />
        )}
      </main>
      <Diary target={diaryTarget} onClosed={leave} />
      <Sheet kind={sheet} surprise={surprise} focus={focus} onClose={leave} />
      <IdeaJarSheet open={jarOpen} onClose={closeJar} />
      <FrameSheet spot={frameSpot} label={theme.spots.find(s => s.id === frameSpot)?.label ?? "Picture frame"} current={frameSpot ? frames[frameSpot] : undefined} onClose={closeFrame} />
      {arranging && <ArrangeTray theme={theme} layout={layout} placing={placing} setPlacing={setPlacing} onDrop={bringBack}
        onDeleted={id => { if (layout.picked.includes(id)) save(unpick(layout, id)); showToast(`${TRACKER[id].title}’s pages were deleted.`); }} />}
      <SpotSheet theme={theme} layout={layout} spot={spotSheet} onClose={() => setSpotSheet(null)}
        onPlace={p => spotSheet && placeOn(spotSheet, p)} onClear={() => { if (spotSheet) save(clearSpot(layout, spotSheet)); }} />
      <DrawerSheet open={drawerOpen} layout={layout} onClose={() => setDrawerOpen(false)} onSettings={() => { setDrawerOpen(false); setSettingsOpen(true); }}
        onArrange={() => { setDrawerOpen(false); setArranging(true); }} />
      <button id="arrangeBtn" className={arranging ? "on" : ""} aria-pressed={arranging} aria-label={arranging ? "Done arranging" : "Arrange the room"} title="Arrange the room"
        onClick={() => setArranging(a => !a)}><ArrangeIcon /></button>
      {!arranging && <button id="drawerBtn" aria-label={drawerCount ? `Drawer (${drawerCount}) and settings` : "Drawer and settings"} title="Drawer & settings" onClick={() => setDrawerOpen(true)}>
        <DrawerIcon />{drawerCount > 0 && <span className="badge">{drawerCount}</span>}</button>}
      {display.timePreview && <TimePreview min={min} preview={clock.preview} setPreview={clock.setPreview} />}
      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} hasDeen={hasDeen} roomTrackers={inRoom(layout)} picked={layout.picked}
        onAddBack={id => save(applyPicks(layout, theme, [...layout.picked, id]))}
        onEditDetails={step => { setSettingsOpen(false); setEditing(step ?? 0); }}
        onArrange={() => { setSettingsOpen(false); setArranging(true); }} onBackup={() => { setSettingsOpen(false); setBackupOpen(true); }} />
      </>}
      <BackupSheet open={backupOpen} onClose={() => setBackupOpen(false)} />
      <div id="toast" className={toast ? "show" : ""} role="status" aria-live="polite">{toast}</div>
    </>
  );
}
