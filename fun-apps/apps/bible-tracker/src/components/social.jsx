// Pieces shared by the Friends tab, the Feed and the Reading page.
import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import { Card, Sheet } from "./ui";
import { cleanNote, NOTE_MAX, parseCode, QUOTE_MAX } from "../lib/socialLogic";

const INVITE_KEY = "bt-invite";

/** Keep an invite code from the link until it's been dealt with, including across Google sign-in. */
export function captureInvite() {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("invite")) return;
    const code = parseCode(url.searchParams.get("invite"));
    if (code) localStorage.setItem(INVITE_KEY, code);
    url.searchParams.delete("invite");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  } catch { /* storage blocked: the code can still be typed in */ }
}
export const pendingInvite = () => { try { return localStorage.getItem(INVITE_KEY) || ""; } catch { return ""; } };
export const clearInvite = () => { try { localStorage.removeItem(INVITE_KEY); } catch { /* ignore */ } };

export function Avatar({ person, size = 40 }) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size, fontSize: size * 0.42 };
  return person?.photo && !broken
    ? <img className="avatar" style={style} src={person.photo} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
    : <span className="avatar" style={style} aria-hidden>{(person?.name || "?").trim().charAt(0).toUpperCase()}</span>;
}

/** Calm states for when friends can't be shown. Returns null when everything is fine. */
/** A favorite verse and/or reflection someone chose to share. */
export function SharedNote({ note }) {
  return (
    <div className="thought">
      <span className="verse-chip">{note.chapter}{note.verse ? `:${note.verse}` : ""}</span>
      {note.verse ? <small className="faint">Favorite verse</small> : null}
      {note.text && <p>{note.text}</p>}
    </div>
  );
}

export function SocialGate({ social }) {
  if (social.status === "on") return null;
  const off = social.status === "off";
  return (
    <div className="page">
      <Card className="empty">
        <span className={`gate-mark ${social.status === "loading" ? "loader-leaf" : ""}`}><Icon type={off ? "users" : "leaf"} size={28} /></span>
        {social.status === "loading" ? <p>Looking for your friends…</p> : <>
          <h2>{off ? "Friends isn't switched on yet" : "Can't reach your friends"}</h2>
          <p>{off ? "Reading together is on its way. Your own reading, plans and analytics work as usual." : "Check your connection and try again. Your own reading is not affected."}</p>
          <button className="btn btn-ghost" onClick={social.retry}>Check again</button>
        </>}
      </Card>
    </div>
  );
}

export function NudgeBanner({ social, onRead }) {
  const { nudges, myToday } = social;
  if (!nudges.length || myToday) return null;
  // The name comes from the friend's profile, not from whatever the nudge says.
  const names = nudges.map((n) => (social.friends.find((f) => f.uid === n.from)?.name || "A friend").split(" ")[0]);
  const who = names.length > 2 ? `${names[0]} and ${names.length - 1} others` : names.join(" and ");
  return (
    <div className="nudge-banner" role="status">
      <Icon type="bell" size={20} />
      <div>
        <b>{who} nudged you</b>
        <p>They're cheering you on. One chapter today?</p>
      </div>
      {onRead && <button className="btn btn-primary btn-sm" onClick={onRead}>Read</button>}
      <button className="btn-quiet nudge-x" onClick={social.dismissNudges} aria-label="Dismiss"><Icon type="x" size={14} /></button>
    </div>
  );
}

export function ThoughtPrompt({ chapter, onWrite, onDismiss }) {
  return (
    <div className="thought-prompt">
      <button className="thought-open" onClick={onWrite}>
        <Icon type="message" size={18} />
        <span><b>Share a thought on {chapter}</b><small>A line or a verse for your friends. Optional.</small></span>
      </button>
      <button className="btn-quiet nudge-x" onClick={onDismiss} aria-label="No thanks"><Icon type="x" size={14} /></button>
    </div>
  );
}

export function ThoughtSheet({ chapters, initial, notes, onSave, onClose }) {
  const [chapter, setChapter] = useState(initial);
  const [form, setForm] = useState({ text: "", verse: "", quote: "" });
  useEffect(() => {
    const n = notes?.find((x) => x.chapter === chapter);
    setForm({ text: n?.text || "", verse: n?.verse || "", quote: n?.quote || "" });
  }, [chapter]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const note = cleanNote({ chapter, ...form });
  return (
    <Sheet title="Share a thought" subtitle="Your friends will see this in their feed." onClose={onClose}
      footer={<>
        <button className="btn btn-quiet" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!note} onClick={() => { onSave(note); onClose(); }}>Share</button>
      </>}>
      <div className="form">
        {chapters.length > 1 && (
          <label>Chapter
            <select className="field" value={chapter} onChange={(e) => setChapter(e.target.value)}>
              {chapters.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        )}
        <label>What stayed with you?
          <textarea className="field" rows={4} maxLength={NOTE_MAX} value={form.text} onChange={set("text")} placeholder={`Something from ${chapter}…`} />
          <span className="count num">{form.text.length}/{NOTE_MAX}</span>
        </label>
        <label>A verse that stood out
          <span className="verse-row">
            <span>{chapter}:</span>
            <input className="field" type="number" inputMode="numeric" min={1} max={176} value={form.verse} onChange={set("verse")} placeholder="16" aria-label="Verse number" />
          </span>
        </label>
        <label>Its words, if you'd like to type them
          <textarea className="field" rows={2} maxLength={QUOTE_MAX} value={form.quote} onChange={set("quote")} />
        </label>
      </div>
    </Sheet>
  );
}

/** Shown once to someone who arrived through an invite link. Nothing is sent without a tap. */
export function InviteSheet({ social, code, onDone, toast }) {
  const [invite, setInvite] = useState(undefined);
  useEffect(() => { social.lookup(code).then(setInvite).catch(() => setInvite(null)); }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  if (invite === undefined) return null;
  const mine = invite?.uid === social.uid;
  const friend = social.friends.some((f) => f.uid === invite?.uid);
  const theyAsked = social.requests.some((r) => r.from === invite?.uid);
  const asked = social.outgoing.some((r) => r.to === invite?.uid);
  const send = () => {
    (theyAsked ? social.accept(invite.uid) : social.invite(invite.uid, code)).catch(() => toast("That didn't go through. Try again from the Friends tab."));
    toast(theyAsked ? `You and ${invite.name} are now friends` : `Request sent to ${invite.name}`);
    onDone();
  };
  const blocked = !invite ? "This invite link isn't valid any more."
    : mine ? "This is your own invite link. Send it to a friend."
      : friend ? `You and ${invite.name} are already friends.`
        : asked && !theyAsked ? `Your request to ${invite.name} is waiting for them to accept.` : "";
  return (
    <Sheet title="Read together" onClose={onDone}
      footer={blocked ? <button className="btn btn-primary" onClick={onDone}>OK</button> : <>
        <button className="btn btn-quiet" onClick={onDone}>Not now</button>
        <button className="btn btn-primary" onClick={send}>{theyAsked ? "Accept" : "Send friend request"}</button>
      </>}>
      {blocked ? <p className="muted">{blocked}</p> : (
        <div className="invite-who">
          <Avatar person={invite} size={72} />
          <h3>{invite.name}</h3>
          <p className="muted">Friends see which chapters you mark as read and the thoughts, verses and reflections you share. Nothing else.</p>
        </div>
      )}
    </Sheet>
  );
}
