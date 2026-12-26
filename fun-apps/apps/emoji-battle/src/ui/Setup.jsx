import { useState } from "react";
import { ARCHETYPES, ARCH_IDS, DECK_SIZE, DEFAULT_DECK, FIGHTERS, LINES, STARTERS, describe } from "../game/data.js";
import { randomNames } from "../game/names.js";
import { play } from "../lib/audio.js";
import { Arch, Atk, Button, Hp, Ladder, Page, Sticker, Thing } from "./bits.jsx";

/** Choose what other players will know you as. */
export function NamePicker({ current, onPick, onBack }) {
  const [names, setNames] = useState(() => randomNames(5));
  return (
    <Page title="Who are you?" onBack={onBack}>
      <div className="card form names">
        <p>{current ? `You're ${current} right now.` : "Pick a name."} Other players see it when they run into your team.</p>
        {names.map((n) => <Button key={n.name} className="btn-row" onClick={() => onPick(n.name)}><Sticker e={n.e} /><span>{n.name}</span></Button>)}
        <Button sound="roll" onClick={() => setNames(randomNames(5))}>Show me others</Button>
      </div>
    </Page>
  );
}

const valid = (deck) => Array.isArray(deck) && deck.length === DECK_SIZE && new Set(deck).size === DECK_SIZE && deck.every((id) => STARTERS.includes(id));
export const okDeck = (deck) => (valid(deck) ? deck : DEFAULT_DECK);

/** Choose the four archetypes a run is built from. */
export function DeckPicker({ initial, book, title = "Build your deck", go = "Start", onDone, onBack }) {
  const [deck, setDeck] = useState(() => okDeck(initial));
  const [open, setOpen] = useState(null);
  const tap = (arch) => {
    const id = LINES[arch][0];
    const has = deck.includes(id);
    setOpen(arch);
    if (!has && deck.length >= DECK_SIZE) { play("no"); return; }
    play(has ? "peel" : "drop");
    setDeck(has ? deck.filter((d) => d !== id) : [...deck, id]);
  };
  const a = open && ARCHETYPES[open];
  const d = open && FIGHTERS[LINES[open][0]];
  return (
    <Page title={title} onBack={onBack} className="deck">
      <div className="book-detail">
        {!a ? <p>Pick {DECK_SIZE}. Your shop only sells these and what you make from them. Fielding two or more of a kind boosts them all.</p> : <>
          <Thing id={d.id} name="" />
          <div>
            <h2>{a.name} <Atk n={d.atk} /><Hp n={d.hp} /></h2>
            <p>{describe(d.id)}</p>
            <Ladder arch={open} at={d.id} book={book} />
            <p className="deck-boost">Good with <Arch id={a.pal} /></p>
          </div>
        </>}
      </div>
      <div className="deck-grid">{ARCH_IDS.map((arch) => {
        const on = deck.includes(LINES[arch][0]);
        return <button type="button" key={arch} className={`${on ? "on" : ""} ${open === arch ? "open" : ""}`} aria-pressed={on} onClick={() => tap(arch)}><Thing id={LINES[arch][0]} name="" /><Arch id={arch} /></button>;
      })}</div>
      <div className="deck-go">
        <Button sound="roll" onClick={() => { setOpen(null); setDeck([...STARTERS].map((id) => [Math.random(), id]).sort((x, y) => x[0] - y[0]).slice(0, DECK_SIZE).map((x) => x[1])); }}>Random</Button>
        <Button tone="go" className="btn-big" disabled={deck.length !== DECK_SIZE} onClick={() => onDone(deck)}>{deck.length === DECK_SIZE ? go : `${deck.length} of ${DECK_SIZE}`}</Button>
      </div>
    </Page>
  );
}
