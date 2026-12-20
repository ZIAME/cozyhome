"use client";
import { supabase, syncConfigured } from "./sync/supabase";

/**
 * Notifications. This device subscribes to web push and saves the subscription (and its time zone) in Supabase;
 * the notify function sends what the person switched on (the synced setting "notify", see notify-rules.ts).
 * Needs sync (sign-in) and NEXT_PUBLIC_VAPID_PUBLIC_KEY. On iPhone it only works from the Home Screen app (iOS 16.4+).
 */
export const VAPID_PUBLIC_KEY = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "").trim();

export type PushSupport = "ok" | "off" | "unsupported" | "ios-home-screen";
export function pushSupport(): PushSupport {
  if (!syncConfigured || !VAPID_PUBLIC_KEY) return "off";
  if (typeof window === "undefined") return "unsupported";
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  if (ios && !standalone) return "ios-home-screen";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  return "ok";
}

const keyBytes = (b64: string) => {
  const s = (b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(s); const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
};
async function registration() {
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
  return navigator.serviceWorker.ready.then(() => reg);
}

/** Is this device subscribed right now? */
export async function isSubscribed() {
  if (pushSupport() !== "ok") return false;
  const reg = await navigator.serviceWorker.getRegistration();
  return !!(await reg?.pushManager.getSubscription()) && Notification.permission === "granted";
}

/** Has the person blocked notifications for this site? (Then only the browser's site settings can undo it.) */
export const pushBlocked = () => typeof Notification !== "undefined" && Notification.permission === "denied";

/** Ask permission, subscribe this device, and save it with its time zone. */
export async function enablePush() {
  if (pushSupport() !== "ok") throw new Error("Notifications aren’t available here.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Notifications are blocked for this site. Allow them in your browser’s site settings, then try again.");
  const reg = await registration();
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }));
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  const sb = await supabase();
  const { data } = await sb.auth.getSession();
  if (!data.session) throw new Error("Sign in to sync first (Backup & sync), then turn this on.");
  const { error } = await sb.from("push_subscriptions").upsert({
    endpoint: j.endpoint, user_id: data.session.user.id, p256dh: j.keys.p256dh, auth: j.keys.auth,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", enabled: true,
  }, { onConflict: "endpoint" });
  if (error) throw new Error(error.message);
}

/** Stop notifications on this device. */
export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    try { const sb = await supabase(); await sb.from("push_subscriptions").delete().eq("endpoint", sub.endpoint); } catch { /* offline: the server drops it when it bounces */ }
    await sub.unsubscribe();
  }
}

/** A local test notification, to check this device shows them. */
export async function testNotification(title: string, body: string) {
  const reg = await registration();
  await reg.showNotification(title, { body, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag: "test", data: { url: "/" } });
}

/**
 * A focus session started (end time) or stopped (null). Saved for the server only when the person is signed in and
 * has the focus notification on, so it can tell their devices when the session ends. Never throws.
 */
export async function pushFocus(endAt: number | null, task: string) {
  try {
    if (!syncConfigured || !VAPID_PUBLIC_KEY) return;
    const { getSetting } = await import("./db");
    const { readNotify, isOn } = await import("./notify-rules");
    const sb = await supabase();
    const { data } = await sb.auth.getSession();
    if (!data.session) return;
    const uid = data.session.user.id;
    if (endAt && isOn(readNotify(await getSetting("notify", null)), "focus")) {
      await sb.from("push_timers").upsert({ user_id: uid, end_at: new Date(endAt).toISOString(), task: task.slice(0, 80) }, { onConflict: "user_id" });
    } else await sb.from("push_timers").delete().eq("user_id", uid);
  } catch { /* offline: worst case, one notification the app already showed */ }
}
