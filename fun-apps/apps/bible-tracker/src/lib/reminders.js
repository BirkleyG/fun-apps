// Daily reading reminders.
//
// The browser stores a Web Push subscription for this device in Firestore at
// users/{uid}/apps/bible-tracker-reminders. A scheduled GitHub Action
// (.github/workflows/bible-reminders.yml) checks every few minutes and sends the push
// when one of your reminder times arrives in your time zone.
import { deleteField, doc, FieldPath, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import { todayStr } from "./dates";

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY;
const DEVICE_KEY = "bt-push-device";

export const DEFAULT_REMINDER = { enabled: false, times: ["07:30"], days: [0, 1, 2, 3, 4, 5, 6], skipIfRead: true };

export const pushServerConfigured = Boolean(VAPID);
export const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
export const permission = () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission);
export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

const ref = (uid) => doc(db, "users", uid, "apps", "bible-tracker-reminders");

export async function loadReminder(uid) {
  const snap = await getDoc(ref(uid));
  const data = snap.exists() ? snap.data() : {};
  return { ...DEFAULT_REMINDER, ...data, subscriptions: data.subscriptions || {} };
}

export function saveReminder(uid, patch) {
  return setDoc(ref(uid), { ...patch, tz: timeZone(), updatedAt: serverTimestamp() }, { merge: true });
}

/** Tell the reminder sender you've read today, so "skip if already read" works. */
export function markReadToday(uid) {
  return setDoc(ref(uid), { lastReadDate: todayStr(), tz: timeZone() }, { merge: true }).catch(() => undefined);
}

function urlBase64ToUint8Array(base64) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
function hashId(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return `d${h.toString(36)}`; }
function deviceLabel() {
  const ua = navigator.userAgent;
  const os = /iphone|ipad/i.test(ua) ? "iPhone/iPad" : /android/i.test(ua) ? "Android" : /mac/i.test(ua) ? "Mac" : /windows/i.test(ua) ? "Windows" : "Device";
  const br = /edg/i.test(ua) ? "Edge" : /chrome|crios/i.test(ua) ? "Chrome" : /firefox/i.test(ua) ? "Firefox" : /safari/i.test(ua) ? "Safari" : "Browser";
  return `${os} · ${br}`;
}

export const thisDeviceId = () => { try { return localStorage.getItem(DEVICE_KEY); } catch { return null; } };

/** Ask for permission and register this device for push reminders. */
export async function enableOnThisDevice(uid) {
  if (!pushSupported()) throw new Error(isIos() && !isStandalone()
    ? "On iPhone, first add Scripture to your Home Screen (Share → Add to Home Screen), open it from there, then turn reminders on."
    : "This browser doesn't support notifications.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Notifications are blocked. Allow them for this site in your browser settings, then try again.");
  if (!VAPID) return null; // permission granted; push delivery not configured on the server yet
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID) });
  const json = sub.toJSON();
  const id = hashId(json.endpoint);
  await setDoc(ref(uid), {
    subscriptions: { [id]: { endpoint: json.endpoint, keys: json.keys, device: deviceLabel(), addedAt: Date.now() } },
    tz: timeZone(),
  }, { merge: true });
  try { localStorage.setItem(DEVICE_KEY, id); } catch { /* ignore */ }
  return id;
}

export async function disableOnThisDevice(uid) {
  const id = thisDeviceId();
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    await sub?.unsubscribe();
  } catch { /* ignore */ }
  if (id) await updateDoc(ref(uid), new FieldPath("subscriptions", id), deleteField()).catch(() => undefined);
  try { localStorage.removeItem(DEVICE_KEY); } catch { /* ignore */ }
}

export async function removeDevice(uid, id) {
  await updateDoc(ref(uid), new FieldPath("subscriptions", id), deleteField());
  if (id === thisDeviceId()) await disableOnThisDevice(uid);
}

/** Show a notification right now from this device (checks permission + display, no server needed). */
export async function testNotification(body = "This is what your reminder will look like.") {
  if (permission() !== "granted") throw new Error("Allow notifications first.");
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification("Time for Scripture", {
    body, tag: "bible-reminder-test",
    icon: `${import.meta.env.BASE_URL}icon-192.png`,
    badge: `${import.meta.env.BASE_URL}icon-192.png`,
    data: { url: window.location.href },
  });
}

const DAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

/** Calendar fallback: a repeating event with an alert, works on every phone with no setup. */
export function downloadCalendarFile({ times, days }) {
  const now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const ymd = todayStr().replace(/-/g, "");
  const byday = (days?.length ? days : [0, 1, 2, 3, 4, 5, 6]).map((d) => DAY_CODES[d]).join(",");
  const url = `${window.location.origin}${import.meta.env.BASE_URL}`;
  const events = (times?.length ? times : ["07:30"]).map((t, i) => {
    const [h, m] = t.split(":");
    return [
      "BEGIN:VEVENT",
      `UID:scripture-reminder-${i}-${ymd}@fun-apps`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${ymd}T${h.padStart(2, "0")}${m.padStart(2, "0")}00`,
      "DURATION:PT15M",
      `RRULE:FREQ=WEEKLY;BYDAY=${byday}`,
      "SUMMARY:📖 Read your Bible",
      `DESCRIPTION:Open Scripture: ${url}`,
      `URL:${url}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Time to read your Bible", "TRIGGER:PT0M", "END:VALARM",
      "END:VEVENT",
    ].join("\r\n");
  });
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Fun Apps//Scripture//EN", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = "scripture-reminder.ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
