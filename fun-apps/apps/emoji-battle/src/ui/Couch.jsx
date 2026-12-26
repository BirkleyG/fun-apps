import { useState } from "react";
import { randomNames } from "../game/names.js";
import { hash, randomSeed } from "../game/rng.js";
import { newRun, openShop } from "../game/run.js";
import Battle from "./Battle.jsx";
import Scene, { placeFor } from "./Scene.jsx";
import { DeckPicker } from "./Setup.jsx";
import Shop from "./Shop.jsx";
import { Button, Page, Sticker } from "./bits.jsx";

export const VS_GOAL = 5;
export const FACES = ["🟥", "🟦"];
const fresh = (names, decks) => { const seed = randomSeed(); return { names, decks, seed, score: [0, 0], runs: [0, 1].map((i) => newRun(hash(`${seed}:${i}`), { unlocked: decks[i] })), turn: 0, phase: "pass" }; };

export const Score = ({ score, names }) => <span className="wins" aria-label={`${names[0]} ${score[0]}, ${names[1]} ${score[1]}`}>{FACES[0]} {score[0]} – {score[1]} {FACES[1]}</span>;

/** Two players, one device: take turns shopping, then watch it play out. */
export default function Couch({ book, onDiscover, onExit }) {
  const [names, setNames] = useState(() => randomNames(2).map((n) => n.name));
  const [m, setM] = useState(null);
  const [decks, setDecks] = useState(null); // null until the names are settled
  if (!m && decks) {
    const who = decks.length;
    return <DeckPicker key={who} book={book} title={`${names[who]}'s deck`} go={who ? "Start" : "Next"} onBack={() => setDecks(who ? [] : null)}
      onDone={(d) => { if (who) setM(fresh(names, [...decks, d])); else setDecks([d]); }} />;
  }
  if (!m) {
    return (
      <Page title="Same phone" onBack={onExit}>
        <form className="card form" onSubmit={(e) => { e.preventDefault(); setNames(names.map((n, i) => n.trim() || `Player ${i + 1}`)); setDecks([]); }}>
          <p>Take turns building a team, then watch them fight. First to {VS_GOAL} wins.</p>
          {names.map((n, i) => <label key={i}>{FACES[i]} Player {i + 1}<input value={n} maxLength={18} placeholder="Name" onChange={(e) => setNames(names.map((o, j) => (j === i ? e.target.value : o)))} /></label>)}
          <button type="submit" className="btn btn-go btn-big">Start</button>
        </form>
      </Page>
    );
  }
  const { round } = m.runs[0];
  if (m.phase === "pass") {
    return (
      <div className="over"><Scene place={placeFor(round)} /><div className="over-card">
        <Sticker e={FACES[m.turn]} className="over-top" /><h1>{m.names[m.turn]}'s turn</h1><p>Round {round}. {m.names[1 - m.turn]}, no peeking.</p>
        <Button tone="go" className="btn-big" onClick={() => setM({ ...m, phase: "shop" })}>I'm {m.names[m.turn]}</Button>
      </div></div>
    );
  }
  if (m.phase === "shop") {
    return <Shop key={`${m.turn}-${round}`} run={m.runs[m.turn]} book={book} onDiscover={onDiscover} onQuit={onExit} hud={<Score score={m.score} names={m.names} />} fightLabel={m.turn ? "Fight!" : "Done"}
      onRun={(run) => setM((p) => ({ ...p, runs: p.runs.map((r, i) => (i === p.turn ? run : r)) }))}
      onFight={() => setM((p) => (p.turn ? { ...p, phase: "battle" } : { ...p, turn: 1, phase: "pass" }))} />;
  }
  if (m.phase === "battle") {
    return <Battle key={round} neutral teams={m.runs.map((r) => r.team)} names={m.names.map((name, i) => ({ name, e: FACES[i] }))} seed={hash(`${m.seed}:fight:${round}`)} round={round}
      onDone={(w) => {
        const score = m.score.map((s, i) => s + (i === w ? 1 : 0));
        setM(score.includes(VS_GOAL) ? { ...m, score, phase: "over" } : { ...m, score, turn: 0, phase: "pass", runs: m.runs.map(openShop) });
      }} />;
  }
  const w = m.score[0] > m.score[1] ? 0 : 1;
  return (
    <div className="over won"><Scene place={placeFor(round)} /><div className="over-card">
      <Sticker e="👑" className="over-top" /><h1>{m.names[w]} wins!</h1><p>{m.score[w]} to {m.score[1 - w]}, in {round} rounds.</p>
      <Button tone="go" className="btn-big" onClick={() => setM(fresh(m.names, m.decks))}>Rematch</Button><div className="row"><Button onClick={onExit}>Menu</Button></div>
    </div></div>
  );
}
