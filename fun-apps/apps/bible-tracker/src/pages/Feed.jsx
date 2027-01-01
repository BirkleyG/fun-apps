import { Icon } from "../components/Icon";
import { Card } from "../components/ui";
import { Avatar, SocialGate } from "../components/social";
import { buildFeed, dayOf, REACTIONS, summarizeChapters } from "../lib/socialLogic";
import { fmtDate } from "../lib/dates";

export default function Feed({ social, onWrite, onFriends, toast }) {
  const gate = SocialGate({ social });
  if (gate) return gate;

  const people = Object.fromEntries(social.friends.map((f) => [f.uid, f]));
  people[social.uid] = { ...social.me, uid: social.uid, name: "You" };
  const posts = buildFeed(social.byPerson).filter((p) => people[p.uid]);

  return (
    <div className="page">
      {posts.map((p) => (
        <Post key={`${p.uid}-${p.date}`} post={p} person={people[p.uid]} people={people} social={social} onWrite={onWrite} toast={toast} />
      ))}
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
