import { Icon } from "../components/Icon";
import { Card } from "../components/ui";
import { Avatar, SharedNote, SocialGate } from "../components/social";
import { buildFeed, dateIn, dayOf, REACTIONS, summarizeChapters } from "../lib/socialLogic";
import { fmtDate } from "../lib/dates";

export default function Feed({ social, onWrite, onReflect, onFriends, toast }) {
  const gate = SocialGate({ social });
  if (gate) return gate;

  const people = Object.fromEntries(social.friends.map((f) => [f.uid, f]));
  people[social.uid] = { ...social.me, uid: social.uid, name: "You" };
  const posts = buildFeed(social.byPerson, social.sharedByPerson).filter((p) => people[p.uid]);

  return (
    <div className="page">
      {posts.map((p) => (p.kind === "note" ? <NotePost key={`${p.uid}-n-${p.chapter}`} note={p} person={people[p.uid]} social={social} onReflect={onReflect} /> : (
        <Post key={`${p.uid}-${p.date}`} post={p} person={people[p.uid]} people={people} social={social} onWrite={onWrite} toast={toast} />
      )))}
      {!posts.length && (
        <Card className="empty">
          <span className="gate-mark"><Icon type="message" size={28} /></span>
          <h2>Nothing here yet</h2>
          <p>{social.friends.length ? "When you or your friends mark a chapter as read, it shows up here." : "Add a friend, and their reading and thoughts will appear here beside yours."}</p>
          {!social.friends.length && <button className="btn btn-primary" onClick={onFriends}><Icon type="users" size={16} />Add a friend</button>}
        </Card>
      )}
      {posts.length > 0 && social.hasMore && <button className="btn btn-ghost" onClick={social.more}>Show earlier days</button>}
    </div>
  );
}

function when(date, person) {
  const now = new Date();
  if (date === dayOf(person, now)) return "Today";
  if (date === dayOf(person, new Date(now.getTime() - 86400000))) return "Yesterday";
  return fmtDate(date, { weekday: "short", month: "short", day: "numeric" });
}

function NotePost({ note, person, social, onReflect }) {
  const mine = note.uid === social.uid;
  const clock = mine ? { offsetMin: -new Date().getTimezoneOffset() } : person;
  return (
    <article className="card post">
      <header>
        <Avatar person={person} size={40} />
        <div>
          <b>{person.name}</b>
          <span className="tiny faint">{when(dateIn(clock.tz, clock.offsetMin, new Date(note.at)), clock)}</span>
        </div>
      </header>
      <SharedNote note={note} />
      {mine && <footer>
        <button className="react" onClick={() => onReflect(note.chapter)}><Icon type="edit" size={14} />Edit or stop sharing</button>
        {!social.sharing && <span className="tiny faint">Hidden from friends while sharing is off</span>}
      </footer>}
    </article>
  );
}

function Post({ post, person, people, social, onWrite, toast }) {
  const mine = post.uid === social.uid;
  const reactions = post.reactions || {};
  const clock = mine ? { offsetMin: -new Date().getTimezoneOffset() } : person;
  const toggle = (type) => social.react(post, reactions[social.uid] === type ? null : type).catch(() => toast("Couldn't react just now."));
  return (
    <article className="card post">
      <header>
        <Avatar person={person} size={40} />
        <div>
          <b>{person.name}</b>
          <span className="tiny faint">{when(post.date, clock)}</span>
        </div>
      </header>
      <h3><Icon type="book" size={16} color="var(--leaf-2)" />{summarizeChapters(post.chapters)}</h3>
      {(post.notes || []).map((n) => (
        <div key={n.chapter} className="thought">
          <span className="verse-chip">{n.chapter}{n.verse ? `:${n.verse}` : ""}</span>
          {n.quote && <blockquote>{n.quote}</blockquote>}
          {n.text && <p>{n.text}</p>}
        </div>
      ))}
      <footer>
        {mine ? <>
          {Object.entries(reactions).map(([uid, type]) => {
            const r = REACTIONS.find((x) => x.id === type);
            return r && <span key={uid} className="react got"><Icon type={r.icon} size={14} />{people[uid]?.name.split(" ")[0] || "A friend"}</span>;
          })}
          {social.sharing && when(post.date, clock) === "Today" && <button className="react" onClick={() => onWrite(post.chapters[post.chapters.length - 1])}><Icon type="message" size={14} />{post.notes?.length ? "Edit or add a thought" : "Add a thought"}</button>}
        </> : REACTIONS.map((r) => {
          const count = Object.values(reactions).filter((t) => t === r.id).length;
          const on = reactions[social.uid] === r.id;
          return (
            <button key={r.id} className={`react ${on ? "on" : ""}`} aria-pressed={on} onClick={() => toggle(r.id)}>
              <Icon type={r.icon} size={14} />{r.label}{count > 0 && <span className="num">{count}</span>}
            </button>
          );
        })}
      </footer>
    </article>
  );
}
