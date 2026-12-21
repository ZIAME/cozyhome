"use client";
import { useEffect, useState } from "react";
import { FIVE, METHODS, defaultsFor, type MethodId, type PrayerName, type PrayerSettings } from "@/lib/prayer";
import { useProfile, type Profile } from "@/lib/profile";
import { useDisplay } from "@/lib/display";
import { COUNTRIES } from "@/data/cities";
import { CONTACT_EMAIL } from "@/lib/report";
import { Modal, TrackerIcon } from "./Arrange";
import { MAX_PILLS, PILL_NAMES, PILL_ORDER, pickPills, setChosenPills, useChosenPills } from "@/lib/pills";
import { TRACKER } from "@/room/catalogue";
import { PrayerTimesBox } from "./Onboarding";
import { StreakToggle } from "@/diary/privacy";
import { ReportMistake } from "./Report";
import { Credits, Privacy } from "./Legal";
import { disablePush, enablePush, isSubscribed, pushBlocked, pushSupport, testNotification, type PushSupport } from "@/lib/push";
import { useNotifyPrefs } from "@/lib/notify";
import { restoreTracker, trashTracker, usePutAway, useTrash } from "@/lib/trash";
import { goneAt } from "@/lib/trash-rules";
import { isOn, notesFor, timeOf, type NoteKind } from "@/lib/notify-rules";
import { useSyncStatus } from "@/lib/sync";
import { playFlip, setSfx, sfxOn } from "@/lib/sfx";

const VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "0.1.0";
/** The deployed commit (Vercel sets this when system environment variables are exposed), to tell which build a phone has. */
const BUILD = (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7);

type Props = {
  open: boolean; onClose: () => void; hasDeen: boolean; onEditDetails: () => void; onBackup: () => void;
  roomTrackers: string[]; picked: string[]; onAddBack: (tracker: string) => void;
};

/** Everything adjustable in one place. */
export function SettingsSheet({ open, onClose, hasDeen, onEditDetails, onBackup, roomTrackers, picked, onAddBack }: Props) {
  const { profile, save } = useProfile();
  const [display, setDisplay] = useDisplay();
  const [page, setPage] = useState<null | "credits" | "privacy">(null);
  useEffect(() => { if (!open) setPage(null); }, [open]);
  if (page) return (
    <Modal open={open} eyebrow="Settings" title={page === "credits" ? "Credits" : "Privacy"} onClose={onClose} wide>
      <button className="ob-link" onClick={() => setPage(null)}>← Back to settings</button>
      {page === "credits" ? <Credits /> : <Privacy />}
    </Modal>
  );
  return (
    <Modal open={open} eyebrow="Your room" title="Settings" onClose={onClose} wide>
      {profile && <YouSection profile={profile} save={save} onEditDetails={onEditDetails} />}
      <PillsSection room={roomTrackers} />
      <PutAwaySection picked={picked} onAddBack={onAddBack} />
      {profile && hasDeen && <PrayerSection profile={profile} save={save} />}

      <NotifySection onBackup={onBackup} room={roomTrackers} />

      <section className="bk-sec">
        <h3>Privacy</h3>
        <div className="bk-row"><div><b>Streaks</b><small>Hide every streak in the app. Prayer is between you and Allah.</small></div><StreakToggle /></div>
        <div className="bk-row"><div><b>Backup & sync</b><small>Download everything, or keep your devices in step.</small></div><button className="ghost-btn" onClick={onBackup}>Open</button></div>
      </section>

      <section className="bk-sec">
        <h3>Display</h3>
        <Toggle label="Calm motion" hint="Stops animations and the cat’s wandering." on={display.calm} set={v => setDisplay({ calm: v })} />
        <Toggle label="Simple view" hint="A lighter room for slower phones: no stars, clouds, snow or light effects." on={display.simple} set={v => setDisplay({ simple: v })} />
        <SoundToggle />
        <Toggle label="Time preview" hint="A clock button to see the room at any hour of the day." on={display.timePreview} set={v => setDisplay({ timePreview: v })} />
      </section>

      <section className="bk-sec">
        <h3>About</h3>
        <div className="mrow">
          <button className="ghost-btn" onClick={() => setPage("credits")}>Credits</button>
          <button className="ghost-btn" onClick={() => setPage("privacy")}>Privacy</button>
          <ReportMistake className="ghost-btn" what="Something in the app" details="Where in the app:" />
        </div>
        <p className="mnote">Cozy Home {VERSION}{BUILD ? ` · build ${BUILD}` : ""}{CONTACT_EMAIL ? <> · <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></> : null}</p>
      </section>
    </Modal>
  );
}

/** Which (up to three) trackers get a pill under the room. */
export function PillsSection({ room }: { room: string[] }) {
  const chosen = useChosenPills();
  const shown = pickPills(chosen, room);
  const options = PILL_ORDER.filter(id => room.includes(id));
  const toggle = (id: string) => setChosenPills(shown.includes(id) ? shown.filter(x => x !== id) : [...shown, id]);
  return (
    <section className="bk-sec">
      <h3>Home pills</h3>
      <p className="mnote">Choose up to {MAX_PILLS} for under the room. {shown.length}/{MAX_PILLS} chosen.</p>
      {options.length ? <div className="pill-pick">
        {options.map(id => {
          const on = shown.includes(id), t = TRACKER[id];
          return (
            <button key={id} className={"pp" + (on ? " on" : "")} role="checkbox" aria-checked={on} disabled={!on && shown.length >= MAX_PILLS} onClick={() => toggle(id)}>
              <span className="ic" style={{ background: t.colour, color: t.deep }}><TrackerIcon t={t} size={14} /></span>
              <span><b>{t.title}</b><small>{PILL_NAMES[id]}</small></span>
              {on && <i aria-hidden="true">{shown.indexOf(id) + 1}</i>}
            </button>
          );
        })}
      </div> : <p className="mnote">Put a tracker in the room to give it a pill.</p>}
    </section>
  );
}

function Toggle({ label, hint, on, set }: { label: string; hint: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <div className="bk-row">
      <div><b>{label}</b><small>{hint}</small></div>
      <button className={"sw" + (on ? " on" : "")} role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)}><i /></button>
    </div>
  );
}

function YouSection({ profile, save, onEditDetails }: { profile: Profile; save: (p: Profile) => void; onEditDetails: () => void }) {
  const [name, setName] = useState(profile.name);
  useEffect(() => setName(profile.name), [profile.name]);
  const place = profile.place.country && COUNTRIES[profile.place.country] ? `${profile.place.name}, ${COUNTRIES[profile.place.country]}` : profile.place.name;
  return (
    <section className="bk-sec">
      <h3>You</h3>
      <label className="bk-row"><div><b>Name</b><small>In your greeting and on the wall frame.</small></div>
        <input className="k-in st-name" value={name} maxLength={40} aria-label="Your name" onChange={e => setName(e.target.value)}
          onBlur={() => name.trim() && name.trim() !== profile.name && save({ ...profile, name: name.trim() })} /></label>
      <div className="bk-row"><div><b>Home</b><small>{place}</small></div><button className="ghost-btn" onClick={onEditDetails}>Change</button></div>
      <div className="bk-row"><div><b>Trackers</b><small>Add or remove what’s in your room.</small></div><button className="ghost-btn" onClick={onEditDetails}>Change</button></div>
    </section>
  );
}

function PrayerSection({ profile, save }: { profile: Profile; save: (p: Profile) => void }) {
  const set = (prayer: PrayerSettings) => save({ ...profile, prayer });
  const p = profile.prayer, d = defaultsFor(profile.place.country);
  const country = profile.place.country ? COUNTRIES[profile.place.country] : null;
  const usual = p.method === d.method && p.asr === d.asr;
  return (
    <section className="bk-sec">
      <h3>Prayer times</h3>
      <p className="mnote">{usual ? `Using the usual settings${country ? ` for ${country}` : ""}.` : "Changed from the usual settings."} Match these to your local mosque.</p>
      <label className="ob-field">Calculation method
        <select value={p.method} onChange={e => set({ ...p, method: e.target.value as MethodId })}>
          {(Object.keys(METHODS) as MethodId[]).map(m => <option key={m} value={m}>{METHODS[m].name}</option>)}
        </select>
      </label>
      <div className="ob-field" role="radiogroup" aria-label="Asr time">Asr
        <div className="seg">{(["hanafi", "shafii"] as const).map(a => <button key={a} role="radio" aria-checked={p.asr === a} className={p.asr === a ? "on" : ""} onClick={() => set({ ...p, asr: a })}>{a === "hanafi" ? "Hanafi (later)" : "Shafi’i, Maliki, Hanbali"}</button>)}</div>
      </div>
      <label className="ob-field">Short summer nights
        <select value={p.highLat} onChange={e => set({ ...p, highLat: e.target.value as PrayerSettings["highLat"] })}>
          <option value="middle">Middle of the night</option><option value="seventh">One seventh of the night</option><option value="angle">Angle-based</option>
        </select>
      </label>
      {Math.abs(profile.place.lat) <= 48 && <p className="mnote">Only matters far north or south, where summer nights are short.</p>}
      <PrayerTimesBox place={profile.place} prayer={p} onChange={set} bare />
      {!usual && <button className="ob-link" onClick={() => set({ ...p, ...d })}>Go back to the usual settings</button>}
    </section>
  );
}

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Daily topic notification: on/off and the time, for this device. */
function NotifySection({ onBackup, room }: { onBackup: () => void; room: string[] }) {
  const sync = useSyncStatus();
  const { prefs, save } = useNotifyPrefs();
  const [support, setSupport] = useState<PushSupport>("off");
  const [on, setOn] = useState(false), [blocked, setBlocked] = useState(false);
  const [msg, setMsg] = useState(""), [wait, setWait] = useState(false);
  useEffect(() => { setSupport(pushSupport()); setBlocked(pushBlocked()); isSubscribed().then(setOn).catch(() => setOn(false)); }, []);
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setWait(true); setMsg("");
    try { await fn(); setMsg(ok ?? ""); } catch (e) { setMsg(e instanceof Error ? e.message : "That didn’t work. Try again."); setBlocked(pushBlocked()); } finally { setWait(false); }
  };
  const turn = (v: boolean) => run(async () => { if (v) await enablePush(); else await disablePush(); setOn(v); });

  const notes = notesFor(room);
  const groups = [...new Set(notes.map(n => n.tracker ?? "focus"))];
  const flip = (k: NoteKind) => save({ ...prefs, off: prefs.off.includes(k) ? prefs.off.filter(x => x !== k) : [...prefs.off, k] });
  const setAt = (k: NoteKind, m: number) => save({ ...prefs, at: { ...prefs.at, [k]: m } });
  const flipPrayer = (p: PrayerName) => save({ ...prefs, prayers: prefs.prayers.includes(p) ? prefs.prayers.filter(x => x !== p) : FIVE.filter(x => x === p || prefs.prayers.includes(x)) });
  const morningShown = notes.some(n => n.when === "morning");

  let device: React.ReactNode;
  if (support === "off") device = <p className="mnote">Notifications aren’t switched on in this version yet.</p>;
  else if (support === "unsupported") device = <p className="mnote">This browser can’t show notifications. Try Chrome, or install the app.</p>;
  else if (support === "ios-home-screen") device = <p className="mnote">On iPhone, notifications work from the Home Screen app: in Safari, tap Share → Add to Home Screen, then open Cozy Home from there.</p>;
  else if (!sync.email) device = <div className="bk-row"><div><b>Sign in first</b><small>Notifications come through your account.</small></div><button className="ghost-btn" onClick={onBackup}>Backup & sync</button></div>;
  else if (blocked && !on) device = <div className="bk-row"><div><b>Blocked on this device</b><small>Allow notifications for this site in your browser’s settings, then come back.</small></div></div>;
  else device = <div className="bk-row nt-dev">
    <div><b>On this device</b><small>{on ? "The ones below come here, even with the app closed." : "Off here. Your choices below still apply to your other devices."}</small></div>
    <button className={"sw" + (on ? " on" : "")} role="switch" aria-checked={on} aria-label="Notifications on this device" disabled={wait} onClick={() => turn(!on)}><i /></button>
  </div>;
  const usable = support === "ok" && !!sync.email;

  return (
    <section className="bk-sec">
      <h3>Notifications</h3>
      {device}
      {msg && <p className="mnote" role="status">{msg}</p>}
      {usable && <div className={"nt-list" + (on ? "" : " dim")}>
        {morningShown && <div className="nt-group nt-morning"><div className="nt-row">
          <div><b>Morning summary</b><small>Tasks, deadlines and posts below, in one notification</small></div>
          <TimeIn value={prefs.morning} label="Morning summary time" set={m => save({ ...prefs, morning: m })} />
        </div></div>}
        {groups.map(g => {
          const t = TRACKER[g];
          return (
            <div key={g} className="nt-group">
              <h4>{t ? <span className="ic" style={{ background: t.colour, color: t.deep }}><TrackerIcon t={t} size={13} /></span> : null}{t?.title ?? "Focus timer"}</h4>
              {notes.filter(n => (n.tracker ?? "focus") === g).map(n => {
                const live = isOn(prefs, n.id) || (n.id === "prayers" && !prefs.off.includes("prayers"));
                return (
                  <div key={n.id} className={"nt-row" + (live ? "" : " off")}>
                    <div><b>{n.label}</b><small>{n.hint}</small></div>
                    <button className={"sw" + (live ? " on" : "")} role="switch" aria-checked={live} aria-label={`${t?.title ?? ""} ${n.label}`.trim()} onClick={() => flip(n.id)}><i /></button>
                    {n.id === "prayers" && live && <span className="nt-more nt-prayers" role="group" aria-label="Which prayers">
                      {FIVE.map(p => <button key={p} className={"k-chip" + (prefs.prayers.includes(p) ? " on" : "")} aria-pressed={prefs.prayers.includes(p)} onClick={() => flipPrayer(p)}>{p}</button>)}
                    </span>}
                    {n.when === "time" && live && <span className="nt-more"><TimeIn value={timeOf(prefs, n.id)} label={`${n.label} time`} set={m => setAt(n.id, m)} /></span>}
                  </div>
                );
              })}
            </div>
          );
        })}
        {on && <button className="ob-link" onClick={() => run(() => testNotification("Cozy Home", "Notifications are working on this device."), "Sent. If nothing showed, check this app’s notification settings on your phone.")}>Send a test</button>}
      </div>}
    </section>
  );
}

/** A time of day as a native time field; saves when it changes. */
function TimeIn({ value, label, set }: { value: number; label: string; set: (m: number) => void }) {
  const [v, setV] = useState(hhmm(value));
  useEffect(() => setV(hhmm(value)), [value]);
  return <input className="k-in st-time nt-time" type="time" value={v} aria-label={label}
    onChange={e => setV(e.target.value)}
    onBlur={() => { const [h, m] = v.split(":").map(Number); if (!Number.isNaN(h) && h * 60 + (m || 0) !== value) set(h * 60 + (m || 0)); }} />;
}

const plural = (n: number, one: string, many = one + "s") => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const sizeText = (n: number, photos: number) => plural(n, "entry", "entries") + (photos ? ` · ${plural(photos, "photo")}` : "");
const dayText = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/**
 * Trackers out of the room keep their pages ("Put away"); deleting moves them to Recently deleted for 30 days.
 * Hidden when there's nothing in either list.
 */
function PutAwaySection({ picked, onAddBack }: { picked: string[]; onAddBack: (tracker: string) => void }) {
  const away = usePutAway(picked)?.filter(t => TRACKER[t.id] && !TRACKER[t.id].always), trash = useTrash();
  const [asking, setAsking] = useState<string | null>(null);
  const binned = Object.entries(trash ?? {}).sort((a, b) => b[1].at - a[1].at);
  if (!away?.length && !binned.length) return null;
  const name = (id: string) => TRACKER[id]?.title ?? id;
  return (
    <section className="bk-sec">
      <h3>Put away</h3>
      {away?.map(t => asking === t.id ? (
        <div key={t.id} className="bk-row pa-ask" role="alertdialog" aria-labelledby={`pa-${t.id}`}>
          <div><b id={`pa-${t.id}`}>Delete {name(t.id)}’s pages?</b><small>{sizeText(t.n, t.photos)}. You can restore them for 30 days.</small></div>
          <div className="mrow">
            <button className="ghost-btn" onClick={() => setAsking(null)} autoFocus>Keep</button>
            <button className="ghost-btn danger" onClick={() => { trashTracker(t.id); setAsking(null); }}>Delete</button>
          </div>
        </div>
      ) : (
        <div key={t.id} className="bk-row pa-row">
          <span className="ic" style={{ background: TRACKER[t.id]?.colour, color: TRACKER[t.id]?.deep }}>{TRACKER[t.id] && <TrackerIcon t={TRACKER[t.id]} size={14} />}</span>
          <div><b>{name(t.id)}</b><small>{sizeText(t.n, t.photos)}</small></div>
          <div className="mrow">
            <button className="ghost-btn" onClick={() => onAddBack(t.id)}>Add back</button>
            <button className="ghost-btn red" onClick={() => setAsking(t.id)} aria-label={`Delete ${name(t.id)}’s pages`}>Delete</button>
          </div>
        </div>
      ))}
      {binned.length > 0 && <>
        <h4 className="pa-h">Recently deleted</h4>
        {binned.map(([id, e]) => (
          <div key={id} className="bk-row pa-row binned">
            <span className="ic" style={{ background: TRACKER[id]?.colour, color: TRACKER[id]?.deep }}>{TRACKER[id] && <TrackerIcon t={TRACKER[id]} size={14} />}</span>
            <div><b>{name(id)}</b><small>{e.n ? `${plural(e.n, "entry", "entries")} · ` : ""}gone on {dayText(goneAt(e.at))}</small></div>
            <button className="ghost-btn" onClick={() => { restoreTracker(id); onAddBack(id); }}>Restore</button>
          </div>
        ))}
      </>}
    </section>
  );
}

/** Paper sounds in the diary (kept on this device). */
function SoundToggle() {
  const [on, setOn] = useState(true);
  useEffect(() => { setOn(sfxOn()); }, []);
  return <Toggle label="Sounds" hint="A soft slide when the book moves, a rustle when a page turns, and the click of a lamp." on={on} set={v => { setSfx(v); setOn(v); if (v) playFlip(); }} />;
}
