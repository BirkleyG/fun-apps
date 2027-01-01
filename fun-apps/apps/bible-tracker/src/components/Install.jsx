import { useEffect, useState } from "react";
import { isStandalone } from "../lib/reminders";
import { detectPlatform, installSteps, inviteSafeUrl } from "../lib/install";
import { Icon } from "./Icon";
import { Sheet } from "./ui";

// Android/desktop Chrome offers its own install dialog; it fires early, so catch it at import time.
let deferred = null;
const listeners = new Set();
const emit = () => listeners.forEach((f) => f());
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; emit(); });
window.addEventListener("appinstalled", () => { deferred = null; emit(); });

function useInstallPrompt() {
  const [, bump] = useState(0);
  useEffect(() => { const f = () => bump((n) => n + 1); listeners.add(f); return () => listeners.delete(f); }, []);
  return deferred;
}

/** A button that opens the guide. Hidden when already running from the Home Screen.
    `?install=1` in the address opens it straight away, so the link can be sent to a friend. */
export function InstallButton({ className = "btn btn-ghost", style }) {
  const [open, setOpen] = useState(() => !isStandalone() && new URLSearchParams(location.search).has("install"));
  if (isStandalone()) return null;
  return (
    <>
      <button className={className} style={style} onClick={() => setOpen(true)}><Icon type="plus" size={14} />Install to Home Screen</button>
      {open && <InstallSheet onClose={() => { setOpen(false); const u = new URL(location.href); u.searchParams.delete("install"); history.replaceState(null, "", u); }} />}
    </>
  );
}

function InstallSheet({ onClose }) {
  const [platform, setPlatform] = useState(() => detectPlatform(navigator.userAgent, navigator.maxTouchPoints));
  const prompt = useInstallPrompt();
  const [note, setNote] = useState("");
  const install = async () => {
    const e = deferred;
    if (!e) return;
    deferred = null; emit();
    e.prompt();
    const choice = await e.userChoice.catch(() => null);
    if (choice?.outcome === "accepted") setNote("Installing. Look for Scripture on your Home Screen.");
  };
  const share = async () => {
    const url = inviteSafeUrl(location.href);
    try {
      if (navigator.share) await navigator.share({ title: "Scripture", url });
      else { await navigator.clipboard.writeText(url); setNote("Link copied."); }
    } catch { /* share sheet closed */ }
  };
  return (
    <Sheet title="Install to Home Screen" subtitle="Opens full screen, like any other app" onClose={onClose}>
      <div className="seg install-seg">
        {[["ios", "iPhone"], ["android", "Android"]].map(([k, l]) => <button key={k} className={platform === k ? "on" : ""} onClick={() => setPlatform(k)}>{l}</button>)}
      </div>
      {prompt && platform === "android" && <button className="btn btn-primary" style={{ width: "100%", margin: "12px 0 0" }} onClick={install}><Icon type="plus" size={15} />Install now</button>}
      <Walkthrough key={platform} platform={platform} />
      {note && <p className="note">{note}</p>}
      <button className="btn btn-quiet btn-sm" onClick={share}><Icon type="share" size={14} />Send a friend this guide</button>
    </Sheet>
  );
}

/** Looping, drawn stand-in for a screen recording: a small phone with a finger tapping each step. */
function Walkthrough({ platform }) {
  const steps = installSteps(platform);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(() => !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setI((n) => (n + 1) % steps.length), 2600);
    return () => clearTimeout(t);
  }, [i, playing, steps.length]);
  const s = steps[i];
  return (
    <div className="walk">
      <div className={`phone ${platform}`} aria-hidden>
        <div className="ph-bar">{platform === "android" && <><span className="ph-url">…/bible-tracker</span><b className={s.screen === "browser" ? "hit" : ""}>⋮</b></>}</div>
        <div className="ph-page"><i /><i /><i /></div>
        {platform === "ios" && <div className="ph-tools"><span>‹</span><span>›</span><b className={s.screen === "browser" ? "hit" : ""}><Icon type="upload" size={16} /></b><span><Icon type="book" size={14} /></span><span>⧉</span></div>}
        {s.screen === "menu" && <div className="ph-menu">{s.rows.map((r) => <span key={r} className={r === s.target ? "hit" : ""}>{r}</span>)}</div>}
        {s.screen === "confirm" && <div className="ph-confirm"><img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" /><span>Scripture</span><b className="hit">{s.target}</b></div>}
        {s.screen === "home" && <div className="ph-home">{[0, 1, 2, 3, 4, 5].map((n) => <i key={n} />)}<div className="hit"><img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" /><span>Scripture</span></div></div>}
        <span key={i} className={`finger at-${s.screen}`} />
      </div>
      <ol className="walk-steps">
        {steps.map((x, n) => <li key={x.text} className={n === i ? "on" : ""}><button onClick={() => { setI(n); setPlaying(false); }}>{x.text}</button></li>)}
      </ol>
      <button className="btn btn-quiet btn-sm" onClick={() => setPlaying((p) => !p)}>{playing ? "Pause" : "Play"}</button>
      <p className="tiny faint">Illustration. Your phone's menus may look a little different.</p>
    </div>
  );
}
