import { useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import { Card, Toggle } from "../components/ui";
import { DAY_NAMES, fmtDate, todayStr } from "../lib/dates";
import {
  DEFAULT_REMINDER, disableOnThisDevice, downloadCalendarFile, enableOnThisDevice, isIos, isStandalone,
  loadReminder, permission, pushServerConfigured, pushSupported, removeDevice, saveReminder, testNotification, thisDeviceId,
} from "../lib/reminders";
import { isGoalComplete } from "../lib/plans";
import { InstallButton } from "../components/Install";

export const TRANSLATIONS = ["ESV", "NIV", "NLT", "CSB", "NKJV", "KJV", "NASB", "NRSVUE", "MSG"];

export default function Settings({ user, settings, onSettings, goals, onUpdateGoal, onDeleteGoal, onOpenWrapped, onSignOut, toast }) {
  const set = (k, v) => onSettings({ ...settings, [k]: v });
  return (
    <div className="page">
      <button className="card" onClick={onOpenWrapped} style={{ padding: 0, overflow: "hidden", textAlign: "left", display: "block", width: "100%" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, padding: 16, background: "linear-gradient(120deg, var(--leaf) 0%, var(--leaf-2) 60%, var(--gold) 140%)", color: "var(--on-leaf)" }}>
          <Icon type="sparkle" size={26} />
          <div style={{ flex: 1 }}>
            <p className="display" style={{ fontSize: 24, lineHeight: 1 }}>Bible Wrapped</p>
            <p style={{ fontSize: 14, opacity: 0.85, marginTop: 3 }}>Your reading journey, story by story</p>
          </div>
          <Icon type="chevron-right" size={18} />
        </div>
      </button>

      <InstallButton style={{ width: "100%" }} />

      <ReminderSettings user={user} toast={toast} />

      <Card title="Friends">
        <Row icon="users" label="Share my reading with friends" desc="Accepted friends see the chapters you mark as read, your thoughts and the notes you share. Turn off to hide them; chapters read while off are never shared." on={settings.shareReading !== false} onChange={(v) => set("shareReading", v)} />
      </Card>

      <Card title="Reading">
        <div className="set-row">
          <div className="lbl"><Icon type={settings.theme === "dark" ? "moon" : "sun"} size={16} color="var(--ink-3)" /><div>Appearance<p>Morning garden or evening garden</p></div></div>
          <div className="seg">
            {[["light", "Light"], ["dark", "Dark"], ["system", "Auto"]].map(([k, l]) => <button key={k} className={settings.theme === k ? "on" : ""} onClick={() => set("theme", k)}>{l}</button>)}
          </div>
        </div>
        <div className="set-row">
          <div className="lbl"><Icon type="book" size={16} color="var(--ink-3)" /><div>Translation<p>Used by the “Read” button to open each chapter</p></div></div>
          <select className="field" style={{ width: "auto", padding: "6px 10px" }} value={settings.translation || "ESV"} onChange={(e) => set("translation", e.target.value)}>
            {TRANSLATIONS.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
        <Row icon="bookmark" label="Ask for a favorite verse" desc="An optional card after you finish a chapter. Your journal is under Analytics either way." on={settings.versePrompt !== false} onChange={(v) => set("versePrompt", v)} />
        <Row icon="audio" label="Choir sound" desc="A short “Ahh-AHHH!” when you finish a chapter" on={settings.audio} onChange={(v) => set("audio", v)} />
        <Row icon="link" label="Count across plans" desc="Reading a chapter checks it off in every plan that has it" on={settings.crossGoalSharing} onChange={(v) => set("crossGoalSharing", v)} />
        <Row icon="arrow-right" label="Jump to next chapter" desc="Scroll to what's up next when you open a plan" on={settings.autoScroll} onChange={(v) => set("autoScroll", v)} />
      </Card>

      <PlansSettings goals={goals} onUpdateGoal={onUpdateGoal} onDeleteGoal={onDeleteGoal} />

      <Card title="Account">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {user.photoURL ? <img src={user.photoURL} alt="" width={42} height={42} style={{ borderRadius: "50%" }} referrerPolicy="no-referrer" />
            : <div className="brand-mark" style={{ width: 42, height: 42 }}><Icon type="user" size={20} /></div>}
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{user.displayName || "Signed in"}</b>
            <p className="tiny faint" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{user.email}</p>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onSignOut}><Icon type="logout" size={14} />Sign out</button>
        </div>
        <p className="tiny faint" style={{ marginTop: 10, lineHeight: 1.5 }}>You stay signed in on this device until you sign out. All Fun Apps share one sign-in, so signing out of any of them signs you out of this one too.</p>
      </Card>

      <p className="tiny faint" style={{ textAlign: "center", lineHeight: 1.6 }}>Scripture · 66 books · 1,189 chapters<br />Your reading syncs to your Google account.</p>
    </div>
  );
}

function Row({ icon, label, desc, on, onChange }) {
  return (
    <div className="set-row">
      <div className="lbl"><Icon type={icon} size={16} color="var(--ink-3)" /><div>{label}{desc && <p>{desc}</p>}</div></div>
      <Toggle on={on} onChange={onChange} label={label} />
    </div>
  );
}

function ReminderSettings({ user, toast }) {
  const [r, setR] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [perm, setPerm] = useState(permission());
  const myId = thisDeviceId();

  useEffect(() => { loadReminder(user.uid).then(setR).catch(() => setR({ ...DEFAULT_REMINDER, subscriptions: {} })); }, [user.uid]);
  if (!r) return <Card title="Reminders"><p className="small faint">Loading…</p></Card>;

  const patch = (p) => { const next = { ...r, ...p }; setR(next); saveReminder(user.uid, p).catch(() => setError("Couldn't save. Check your connection.")); };
  const devices = Object.entries(r.subscriptions || {});
  const iosNeedsInstall = isIos() && !isStandalone();

  const turnOn = async () => {
    setBusy(true); setError("");
    try {
      const id = await enableOnThisDevice(user.uid);
      setPerm(permission());
      const fresh = await loadReminder(user.uid);
      setR({ ...fresh, enabled: true });
      await saveReminder(user.uid, { enabled: true, times: r.times, days: r.days, skipIfRead: r.skipIfRead });
      toast(id ? "Reminders are on for this device" : "Notifications allowed");
    } catch (e) { setError(e.message || String(e)); }
    setBusy(false);
  };
  const turnOff = async () => {
    setBusy(true);
    patch({ enabled: false });
    setBusy(false);
  };
  const setTime = (i, v) => { const times = [...r.times]; times[i] = v; patch({ times }); };

  return (
    <Card title="Reminders" subtitle="A gentle nudge to read, at the times you choose"
      right={<Toggle on={r.enabled} onChange={(v) => (v ? turnOn() : turnOff())} label="Daily reminder" />}>
      {error && <p className="note" style={{ marginBottom: 10 }}>{error}</p>}
      {!r.enabled && iosNeedsInstall && <p className="note" style={{ marginBottom: 10 }}>On iPhone, reminders only work from the Home Screen app: tap Share → <b>Add to Home Screen</b>, open Scripture from there, then switch this on.</p>}

      <div style={{ opacity: r.enabled ? 1 : 0.55, pointerEvents: r.enabled ? "auto" : "none", transition: "opacity 0.3s" }}>
        <p className="eyebrow" style={{ marginBottom: 8 }}>Times</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          {r.times.map((t, i) => (
            <span key={i} className="time-pill">
              <input type="time" value={t} onChange={(e) => e.target.value && setTime(i, e.target.value)} aria-label={`Reminder time ${i + 1}`} />
              {r.times.length > 1 && <button className="btn-quiet" style={{ borderRadius: 8, padding: 4 }} onClick={() => patch({ times: r.times.filter((_, j) => j !== i) })} aria-label="Remove time"><Icon type="x" size={13} /></button>}
            </span>
          ))}
          {r.times.length < 3 && <button className="btn btn-ghost btn-sm" onClick={() => patch({ times: [...r.times, r.times.length === 1 ? "20:30" : "12:30"] })}><Icon type="plus" size={14} />Add time</button>}
        </div>

        <p className="eyebrow" style={{ margin: "14px 0 8px" }}>Days</p>
        <div className="days">
          {DAY_NAMES.map((d, i) => (
            <button key={d} className={r.days.includes(i) ? "on" : ""} aria-pressed={r.days.includes(i)} aria-label={d}
              onClick={() => patch({ days: r.days.includes(i) ? r.days.filter((x) => x !== i) : [...r.days, i].sort() })}>{d[0]}</button>
          ))}
        </div>

        <div className="set-row" style={{ marginTop: 6 }}>
          <div className="lbl"><Icon type="check-circle" size={16} color="var(--ink-3)" /><div>Skip if I've already read<p>No reminder on days you've already read a chapter</p></div></div>
          <Toggle on={r.skipIfRead} onChange={(v) => patch({ skipIfRead: v })} label="Skip if already read" />
        </div>

        {devices.length > 0 && <>
          <p className="eyebrow" style={{ margin: "10px 0 6px" }}>Devices that get reminders</p>
          {devices.map(([id, d]) => (
            <div key={id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0" }}>
              <Icon type="bell" size={15} color="var(--leaf-2)" />
              <span style={{ flex: 1 }}>{d.device}{id === myId && <span className="tiny faint"> · this device</span>}</span>
              <button className="btn btn-quiet btn-sm" onClick={async () => { await removeDevice(user.uid, id); setR(await loadReminder(user.uid)); }}>Remove</button>
            </div>
          ))}
        </>}
        {r.enabled && pushSupported() && !devices.some(([id]) => id === myId) && pushServerConfigured && (
          <button className="btn btn-ghost btn-sm" style={{ marginTop: 6 }} disabled={busy} onClick={turnOn}><Icon type="bell" size={14} />Also remind me on this device</button>
        )}
      </div>

      {!pushServerConfigured && r.enabled && (
        <p className="note" style={{ marginTop: 12 }}>Notifications are allowed, but the reminder sender hasn't been set up on the site yet, so nothing will arrive until it is. Until then, use <b>Add to calendar</b> below.</p>
      )}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
        <button className="btn btn-ghost btn-sm" disabled={perm !== "granted"} onClick={() => testNotification().then(() => toast("Test sent")).catch((e) => setError(e.message))}><Icon type="bell" size={14} />Send a test</button>
        <button className="btn btn-ghost btn-sm" onClick={() => downloadCalendarFile(r)}><Icon type="calendar" size={14} />Add to calendar</button>
        {r.enabled && myId && <button className="btn btn-quiet btn-sm" onClick={async () => { await disableOnThisDevice(user.uid); setR(await loadReminder(user.uid)); toast("This device won't get reminders"); }}>Stop on this device</button>}
      </div>
      <p className="tiny faint" style={{ marginTop: 10, lineHeight: 1.5 }}>Reminders arrive within about 10 minutes of the time you set ({Intl.DateTimeFormat().resolvedOptions().timeZone}). <b>Add to calendar</b> creates a repeating event with an alert, which works on any phone.</p>
    </Card>
  );
}

function PlansSettings({ goals, onUpdateGoal, onDeleteGoal }) {
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  if (!goals.length) return null;
  return (
    <Card title="Your plans">
      {goals.map((g) => {
        const done = new Set((g.readings || []).map((r) => r.chapter)).size;
        const open = editing === g.id;
        return (
          <div key={g.id} style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Icon type={isGoalComplete(g) ? "trophy" : "target"} size={16} color={isGoalComplete(g) ? "var(--gold)" : "var(--leaf-2)"} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{g.name}</b>
                <p className="tiny faint">{done}/{g.chapters.length} chapters{g.targetDate ? ` · finish by ${fmtDate(g.targetDate)}` : ""}</p>
              </div>
              <button className="btn btn-quiet btn-sm" onClick={() => setEditing(open ? null : g.id)}>{open ? "Done" : "Edit"}</button>
            </div>
            {open && (
              <div style={{ display: "grid", gap: 10, marginTop: 10, paddingLeft: 26 }}>
                <label className="small muted">Name
                  <input className="field" style={{ marginTop: 4 }} defaultValue={g.name} onBlur={(e) => e.target.value.trim() && onUpdateGoal(g.id, { name: e.target.value.trim() })} />
                </label>
                <label className="small muted">Finish by (optional)
                  <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                    <input className="field" type="date" min={todayStr()} value={g.targetDate || ""} onChange={(e) => onUpdateGoal(g.id, { targetDate: e.target.value || null })} />
                    {g.targetDate && <button className="btn btn-quiet btn-sm" onClick={() => onUpdateGoal(g.id, { targetDate: null })}>Clear</button>}
                  </div>
                </label>
                {confirm === g.id
                  ? <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <span className="small" style={{ color: "var(--berry)", flex: 1 }}>Delete this plan and its history?</span>
                      <button className="btn btn-quiet btn-sm" onClick={() => setConfirm(null)}>Keep</button>
                      <button className="btn btn-danger btn-sm" onClick={() => { onDeleteGoal(g.id); setConfirm(null); setEditing(null); }}>Delete</button>
                    </div>
                  : <button className="btn btn-danger btn-sm" style={{ justifySelf: "start" }} onClick={() => setConfirm(g.id)}><Icon type="trash" size={14} />Delete plan</button>}
              </div>
            )}
          </div>
        );
      })}
    </Card>
  );
}
