import { useState } from "react";
import { Icon } from "../components/Icon";
import { Card, Sheet } from "../components/ui";
import { Avatar, NudgeBanner, SharedNote, SocialGate } from "../components/social";
import { inviteLink, parseCode, readingToday, summarizeChapters } from "../lib/socialLogic";

export default function Friends({ social, onRead, onInviteCode, toast }) {
  const [managing, setManaging] = useState(false);
  const [viewing, setViewing] = useState(null); // friend whose shared notes are open
  const gate = SocialGate({ social });
  if (gate) return gate;

  const { friends, byPerson, me, myToday, sharing } = social;
  const rows = friends.map((f) => ({ f, today: f.sharing === false ? null : readingToday(f, byPerson[f.uid]) }));
  rows.sort((a, b) => Number(!!b.today) - Number(!!a.today));
  const readCount = rows.filter((r) => r.today).length + (myToday ? 1 : 0);
  const act = (promise, done) => { promise.catch(() => toast("That didn't go through. Try again in a moment.")); if (done) toast(done); };

  const nudge = (f) => act(social.nudge(f), `Nudged ${f.name.split(" ")[0]}. They'll see it when they open Scripture.`);
  const text = async (f) => {
    const message = `Hey ${f.name.split(" ")[0]}, have you read today? ${window.location.origin}${import.meta.env.BASE_URL}`;
    try {
      if (navigator.share) await navigator.share({ text: message });
      else { await navigator.clipboard.writeText(message); toast("Message copied"); }
    } catch { /* share sheet closed */ }
  };

  return (
    <div className="page">
      <NudgeBanner social={social} onRead={onRead} />

      {social.requests.length > 0 && (
        <Card title="Friend requests">
          {social.requests.map((r) => (
            <div key={r.from} className="person-row">
              <Avatar person={{ name: r.fromName, photo: r.fromPhoto }} />
              <b>{r.fromName}</b>
              <button className="btn btn-quiet btn-sm" onClick={() => act(social.decline(r.from))}>Decline</button>
              <button className="btn btn-primary btn-sm" onClick={() => act(social.accept(r.from), `You and ${r.fromName} are now friends`)}>Accept</button>
            </div>
          ))}
        </Card>
      )}

      <div className="friends-head">
        <div>
          <p className="eyebrow">Today</p>
          <p className="display friends-count">{friends.length ? `${readCount} of ${friends.length + 1} have read` : "Read together"}</p>
        </div>
        {friends.length > 0 && <button className="btn btn-quiet btn-sm" onClick={() => setManaging((v) => !v)}>{managing ? "Done" : "Manage"}</button>}
      </div>

      {friends.length > 0 ? (
        <ul className="bubbles">
          <Bubble person={{ ...me, name: "You" }} today={myToday}>
            {!myToday && <button className="btn btn-primary btn-sm" onClick={onRead}>Read now</button>}
          </Bubble>
          {rows.map(({ f, today }) => (
            <Bubble key={f.uid} person={f} today={today} quiet={f.sharing === false}>
              {managing ? <Remove onRemove={() => act(social.remove(f.uid), `Removed ${f.name}`)} />
                : !today && f.sharing !== false && <>
                  <button className="btn btn-ghost btn-sm" disabled={social.nudged(f)} onClick={() => nudge(f)}>
                    <Icon type={social.nudged(f) ? "check" : "bell"} size={13} />{social.nudged(f) ? "Nudged" : "Nudge"}
                  </button>
                  <button className="link-btn" onClick={() => text(f)}>or send a text</button>
                </>}
              {!managing && social.sharedByPerson[f.uid]?.length > 0 && <button className="link-btn" onClick={() => setViewing(f)}>Verses and notes</button>}
            </Bubble>
          ))}
        </ul>
      ) : (
        <Card><p className="muted">Invite a close friend or two. Each morning you'll see who has read, and you can give a friendly nudge to anyone who hasn't yet.</p></Card>
      )}

      {viewing && friends.some((f) => f.uid === viewing.uid) && (
        <Sheet title={viewing.name} subtitle="Verses and reflections shared with friends" onClose={() => setViewing(null)}>
          <div style={{ display: "grid", gap: 16 }}>
            {(social.sharedByPerson[viewing.uid] || []).map((n) => <SharedNote key={n.chapter} note={n} />)}
            {!social.sharedByPerson[viewing.uid]?.length && <p className="muted">Nothing shared right now.</p>}
            {social.sharedByPerson[viewing.uid]?.length > 0 && social.hasMore && <button className="btn btn-ghost btn-sm" onClick={social.more}>Show more</button>}
          </div>
        </Sheet>
      )}

      <AddFriends social={social} onInviteCode={onInviteCode} toast={toast} />

      {social.outgoing.length > 0 && (
        <Card title="Waiting for an answer">
          {social.outgoing.map((r) => (
            <div key={r.to} className="person-row">
              <span className="avatar" style={{ width: 32, height: 32 }}><Icon type="clock" size={15} /></span>
              <span className="small muted">Request sent</span>
              <button className="btn btn-quiet btn-sm" onClick={() => act(social.cancel(r.to))}>Cancel</button>
            </div>
          ))}
        </Card>
      )}

      <p className="tiny faint" style={{ textAlign: "center", lineHeight: 1.6 }}>
        {sharing ? "Only accepted friends see the chapters you mark as read and the thoughts, verses and reflections you share. Your plans and history stay private."
          : "Sharing is off, so friends can't see your reading. You can turn it on in Settings."}
      </p>
    </div>
  );
}

function Bubble({ person, today, quiet, children }) {
  return (
    <li className={`bubble ${today ? "read" : ""}`}>
      <div className="bubble-ring">
        <Avatar person={person} size={76} />
        {today && <i><Icon type="check" size={13} strokeWidth={3} /></i>}
      </div>
      <b>{person.name}</b>
      <p>{today ? summarizeChapters(today.chapters) : quiet ? "Not sharing" : "Not yet today"}</p>
      {children}
    </li>
  );
}

function Remove({ onRemove }) {
  const [sure, setSure] = useState(false);
  return <button className="btn btn-danger btn-sm" onClick={() => (sure ? onRemove() : setSure(true))}>{sure ? "Confirm" : "Remove"}</button>;
}

function AddFriends({ social, onInviteCode, toast }) {
  const [typed, setTyped] = useState("");
  const code = social.me?.code || "";
  const link = inviteLink(window.location.origin, import.meta.env.BASE_URL, code);
  const copy = (value, label) => navigator.clipboard.writeText(value).then(() => toast(label)).catch(() => toast("Couldn't copy. Press and hold to select it."));
  const share = async () => {
    if (!navigator.share) return copy(link, "Invite link copied");
    try { await navigator.share({ title: "Read with me", text: "Read the Bible with me on Scripture:", url: link }); } catch { /* closed */ }
  };
  const submit = (e) => {
    e.preventDefault();
    const parsed = parseCode(typed);
    if (!parsed) return toast("A code is 8 letters and numbers.");
    setTyped("");
    onInviteCode(parsed);
  };
  return (
    <Card title="Add a friend" subtitle="Send your link, or swap codes">
      <div className="code-row">
        <div><p className="eyebrow">Your code</p><b className="code">{code ? `${code.slice(0, 4)} ${code.slice(4)}` : "········"}</b></div>
        <button className="btn btn-quiet btn-sm" disabled={!code} onClick={() => copy(code, "Code copied")}>Copy</button>
        <button className="btn btn-primary btn-sm" disabled={!code} onClick={share}><Icon type="share" size={14} />Invite</button>
      </div>
      <form className="add-row" onSubmit={submit}>
        <input className="field" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Friend's code or link" aria-label="Friend's code or link" autoCapitalize="characters" autoCorrect="off" />
        <button className="btn btn-ghost" disabled={!typed.trim()}>Add</button>
      </form>
    </Card>
  );
}
