// Sends Bible-reading reminder notifications. Run every ~10 minutes by
// .github/workflows/bible-reminders.yml.
//
// For each user with users/{uid}/apps/bible-tracker-reminders.enabled, if one of their
// reminder times has arrived (in their own time zone) and hasn't been sent today, push a
// notification to each of their devices. Expired devices are removed.
//
// Needs three repository secrets (see README → Bible Tracker → Reminders):
//   FIREBASE_SERVICE_ACCOUNT  JSON key for the Firebase project
//   VITE_VAPID_PUBLIC_KEY     Web Push public key (also baked into the app at build time)
//   VAPID_PRIVATE_KEY         Web Push private key
import admin from "firebase-admin";
import webpush from "web-push";

const WINDOW_MIN = 50; // send if we're within this many minutes after the chosen time (Actions schedules can lag)
const { FIREBASE_SERVICE_ACCOUNT, VITE_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;
const owner = (process.env.GITHUB_REPOSITORY_OWNER || "").toLowerCase();
const SITE = process.env.SITE_URL || (owner ? `https://${owner}.github.io/fun-apps/` : "https://github.io/");
const APP_URL = `${SITE.replace(/\/$/, "")}/bible-tracker/`;
const DRY = process.argv.includes("--dry-run");

if (!FIREBASE_SERVICE_ACCOUNT || !VITE_VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
  console.log("Reminders are not configured yet (missing FIREBASE_SERVICE_ACCOUNT, VITE_VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY). Nothing to do.");
  process.exit(0);
}

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore();
webpush.setVapidDetails(SITE, VITE_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

const DOW = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

function localNow(tz, now = new Date()) {
  let parts;
  try {
    parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
      timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23",
    }).formatToParts(now).map((p) => [p.type, p.value]));
  } catch {
    return localNow("UTC", now);
  }
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute), dow: DOW[parts.weekday] };
}

const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

function readingSummary(data, today) {
  const goals = Array.isArray(data?.goals) ? data.goals : [];
  const goal = goals.find((g) => g.id === data?.activeGoalId);
  let next = null;
  if (goal) {
    const done = new Set((goal.readings || []).map((r) => r.chapter));
    next = (goal.chapters || []).find((c) => !done.has(c)) || null;
  }
  const days = new Set();
  goals.forEach((g) => (g.readings || []).forEach((r) => !r.backfilled && r.date && days.add(r.date)));
  (data?.randomReadings || []).forEach((r) => r.date && days.add(r.date));
  let streak = 0;
  let cursor = days.has(today) ? today : addDays(today, -1);
  while (days.has(cursor)) { streak++; cursor = addDays(cursor, -1); }
  return { next, streak, readToday: days.has(today), planName: goal?.name };
}

function compose({ next, streak, readToday }) {
  const title = readToday ? "One more chapter?" : "Time for Scripture";
  let body = next ? `${next} is up next.` : "Open Scripture and pick up where you left off.";
  if (readToday) body = next ? `You've already read today. ${next} is ready if you'd like more.` : "You've already read today. Well done.";
  else if (streak >= 2) body += ` Keep your ${streak}-day streak going.`;
  return { title, body, url: APP_URL, tag: "bible-reminder" };
}

// Friend nudges (nudges/{from}_{to}) not yet pushed, to people with reminders switched on.
async function sendNudges() {
  const since = admin.firestore.Timestamp.fromMillis(Date.now() - 12 * 3600 * 1000);
  const snaps = await db.collection("nudges").where("createdAt", ">", since).get();
  let sent = 0;
  for (const snap of snaps.docs) {
    const n = snap.data();
    if (n.pushed || n.seen) continue;
    const r = (await db.doc(`users/${n.to}/apps/bible-tracker-reminders`).get()).data();
    if (!r?.enabled) continue;
    const name = (await db.doc(`social/${n.from}`).get()).data()?.name || "A friend";
    const payload = JSON.stringify({ title: `${name} nudged you`, body: "Read a chapter together today?", url: APP_URL, tag: "bible-nudge" });
    if (DRY) { console.log(`[dry-run] would nudge ${n.to}`); continue; }
    for (const sub of Object.values(r.subscriptions || {})) {
      try { await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload, { TTL: 6 * 3600 }); sent++; }
      catch (e) { console.warn(`nudge push failed (${e.statusCode || "?"})`); }
    }
    await snap.ref.update({ pushed: true });
  }
  console.log(`Sent ${sent} nudge notification(s).`);
}

async function main() {
  const userRefs = await db.collection("users").listDocuments();
  const refs = userRefs.map((u) => u.collection("apps").doc("bible-tracker-reminders"));
  let sent = 0, checked = 0;
  for (let i = 0; i < refs.length; i += 100) {
    const snaps = refs.length ? await db.getAll(...refs.slice(i, i + 100)) : [];
    for (const snap of snaps) {
      if (!snap.exists) continue;
      const r = snap.data();
      const subs = Object.entries(r.subscriptions || {});
      if (!r.enabled || subs.length === 0) continue;
      checked++;
      const now = localNow(r.tz || "UTC");
      const days = Array.isArray(r.days) && r.days.length ? r.days : [0, 1, 2, 3, 4, 5, 6];
      if (!days.includes(now.dow)) continue;
      const sentKeys = Array.isArray(r.sentKeys) ? r.sentKeys : [];
      const due = (r.times || []).filter((t) => {
        const [h, m] = String(t).split(":").map(Number);
        const at = h * 60 + m;
        return now.minutes >= at && now.minutes < at + WINDOW_MIN && !sentKeys.includes(`${now.date} ${t}`);
      });
      if (!due.length) continue;
      const keys = due.map((t) => `${now.date} ${t}`);

      if (r.skipIfRead && r.lastReadDate === now.date) {
        if (!DRY) await snap.ref.update({ sentKeys: [...sentKeys, ...keys].slice(-20) });
        continue;
      }

      const appDoc = await snap.ref.parent.doc("bible-tracker").get();
      const summary = readingSummary(appDoc.data(), now.date);
      if (r.skipIfRead && summary.readToday) {
        if (!DRY) await snap.ref.update({ sentKeys: [...sentKeys, ...keys].slice(-20) });
        continue;
      }
      const payload = JSON.stringify(compose(summary));

      const dead = [];
      for (const [id, sub] of subs) {
        if (DRY) { console.log(`[dry-run] would notify ${snap.ref.parent.parent.id} on ${sub.device}: ${payload}`); continue; }
        try {
          await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload, { TTL: 60 * 60, urgency: "normal", topic: "bible-reminder" });
          sent++;
        } catch (e) {
          if (e.statusCode === 404 || e.statusCode === 410) dead.push(id);
          else console.warn(`push failed (${e.statusCode || "?"}) for one device: ${e.body || e.message}`);
        }
      }
      if (!DRY) {
        const update = { sentKeys: [...sentKeys, ...keys].slice(-20), lastSentAt: admin.firestore.FieldValue.serverTimestamp() };
        dead.forEach((id) => { update[`subscriptions.${id}`] = admin.firestore.FieldValue.delete(); });
        await snap.ref.update(update);
      }
    }
  }
  console.log(`Checked ${checked} reminder setting(s); sent ${sent} notification(s).`);
  await sendNudges();
}

main().catch((e) => { console.error(e); process.exit(1); });
