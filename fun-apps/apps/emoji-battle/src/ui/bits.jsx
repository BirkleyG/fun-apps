import { ARCHETYPES, FIGHTERS, LINES, PACK, THINGS, packLevel } from "../game/data.js";
import { stickerUrl } from "../lib/sprites.js";
import { play } from "../lib/audio.js";

export const Sticker = ({ e, name = "", className = "", ...rest }) => <img className={`sticker ${className}`} src={stickerUrl(e)} alt={name} draggable="false" {...rest} />;
export const Thing = ({ id, ...rest }) => <Sticker e={THINGS[id].e} name={THINGS[id].name} {...rest} />;

export function Button({ children, tone = "white", sound = "tap", onClick, className = "", ...rest }) {
  return <button type="button" className={`btn btn-${tone} ${className}`} onClick={(ev) => { play(sound); onClick?.(ev); }} {...rest}>{children}</button>;
}

export const Atk = ({ n }) => <span className="stat stat-atk" aria-label={`${n} attack`}><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2l5 7 8-3 0 9 7 5-7 5 0 9-8-3-5 7-5-7-8 3 0-9-7-5 7-5 0-9 8 3Z" /></svg><b>{n}</b></span>;
export const Hp = ({ n }) => <span className="stat stat-hp" aria-label={`${n} health`}><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 37C6 27 2 20 2 13 2 7 7 3 12 3c4 0 7 2 8 5 1-3 4-5 8-5 5 0 10 4 10 10 0 7-4 14-18 24Z" /></svg><b>{n}</b></span>;

export const Level = ({ n }) => (n > 1 ? <span className={`level t${n}`} aria-label={`Form ${n} of 4`}>{"★".repeat(n - 1)}</span> : null);
export const PERKS = { shield: "🛡️", skull: "💀" };

export const Arch = ({ id, children }) => <span className={`arch arch-${id}`}>{ARCHETYPES[id].name}{children}</span>;
/** An archetype's four forms in order. Forms you have not made yet stay in shadow; `at` marks the current one. */
export const Ladder = ({ arch, at, book }) => (
  <span className="ladder">{LINES[arch].map((id, i) => {
    const seen = i === 0 || id === at || book.includes(id);
    return <span key={id} className={id === at ? "at" : ""}>{i > 0 && <i>›</i>}<Sticker e={FIGHTERS[id].e} name={seen ? FIGHTERS[id].name : "Not found yet"} className={seen ? "" : "shadow"} /></span>;
  })}</span>
);
/** Fighters needed for the next boost. */
export const goalOf = (n) => PACK[Math.min(packLevel(n), PACK.length - 1)];

export const Coin = () => <svg className="coin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#d98a00" /><circle cx="12" cy="11" r="10" fill="#ffc928" /><circle cx="12" cy="11" r="6.4" fill="none" stroke="#d98a00" strokeWidth="2" /></svg>;

export function Page({ title, onBack, children, className = "" }) {
  return (
    <div className={`page ${className}`}>
      <header className="page-top">{onBack && <Button className="btn-round" onClick={onBack} aria-label="Back">←</Button>}<h1>{title}</h1></header>
      <main className="page-body">{children}</main>
    </div>
  );
}
