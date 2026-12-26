import { useState } from "react";
import { ARCHETYPES, ARCH_IDS, DECK_SIZE, DEFAULT_DECK, FIGHTERS, PACK, STARTER, STARTERS } from "../game/data.js";
import { randomNames } from "../game/names.js";
import { play } from "../lib/audio.js";
import { Arch, Atk, Button, Hp, Page, Sticker, Thing } from "./bits.jsx";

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

/** Choose the six archetypes a run is built from. */
export function DeckPicker({ initial, title = "Build your deck", go = "Start", onDone, onBack }) {
  const [deck, setDeck] = useState(() => okDeck(initial));
  const [open, setOpen] = useState(null);
  const tap = (arch) => {
    const id = STARTER[arch];
    const has = deck.includes(id);
    setOpen(arch);
    if (!has && deck.length >= DECK_SIZE) { play("no"); return; }
    play(has ? "peel" : "drop");
    setDeck(has ? deck.filter((d) => d !== id) : [...deck, id]);
  };
  const a = open && ARCHETYPES[open];
  const d = open && FIGHTERS[STARTER[open]];
  return (
    <Page title={title} onBack={onBack} className="deck">
      <div className="book-detail">
        {!a ? <p>Pick {DECK_SIZE}. Only these, and whatever you smash them into, turn up in your shop. Fighters that share an archetype boost each other.</p> : <>
          <Thing id={d.id} name="" />
          <div>
            <h2>{a.name} <Atk n={d.atk} /><Hp n={d.hp} /></h2>
            <p>{d.abs[0].t(1)}</p>
            <p className="deck-boost">With {PACK.join(", ")} points: {a.boost.map((n) => `+${n}`).join(", ")}. Good with <Arch id={a.pal} /></p>
          </div>
        </>}
      </div>
      <div className="deck-grid">{ARCH_IDS.map((arch) => {
        const on = deck.includes(STARTER[arch]);
        return <button type="button" key={arch} className={`${on ? "on" : ""} ${open === arch ? "open" : ""}`} aria-pressed={on} onClick={() => tap(arch)}><Thing id={STARTER[arch]} name="" /><Arch id={arch} /></button>;
      })}</div>
      <div className="deck-go">
        <Button sound="roll" onClick={() => { setOpen(null); setDeck([...STARTERS].map((id) => [Math.random(), id]).sort((x, y) => x[0] - y[0]).slice(0, DECK_SIZE).map((x) => x[1])); }}>Random</Button>
        <Button tone="go" className="btn-big" disabled={deck.length !== DECK_SIZE} onClick={() => onDone(deck)}>{deck.length === DECK_SIZE ? go : `${deck.length} of ${DECK_SIZE}`}</Button>
      </div>
    </Page>
  );
}
