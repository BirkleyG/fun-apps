import { useEffect, useMemo, useRef, useState } from "react";
import { fight } from "../game/battle.js";
import { play } from "../lib/audio.js";
import BattleView from "./battleView.js";
import Scene, { placeFor } from "./Scene.jsx";
import { Button, Sticker } from "./bits.jsx";

const WORDS = { win: ["Flattened!", "Too easy!", "Sticker shock!", "Crushed it!"], lose: ["Ouch.", "That stung.", "Peeled off."], draw: ["Everyone fell over."] };

let preferFast = false; // remembered between fights

/** teams[0] vs teams[1]; `mine` picks which one stands on the left. */
export default function Battle({ teams, names, mine = 0, seed, round, onDone, line, neutral }) {
  const canvas = useRef(null);
  const view = useRef(null);
  const [over, setOver] = useState(false);
  const [fast, setFast] = useState(preferFast);
  const script = useMemo(() => fight(teams[0], teams[1], seed), [seed]); // teams are fixed for a given seed
  const result = script.winner < 0 ? "draw" : script.winner === mine ? "win" : "lose";

  useEffect(() => {
    let live = true;
    let v = null;
    document.fonts?.load?.('20px "Bagel Fat One"').catch(() => undefined).finally(() => {
      if (!live) return;
      v = new BattleView(canvas.current, script, mine, () => { if (live) { setOver(true); play(neutral || result !== "lose" ? "win" : "lose"); } });
      if (preferFast) v.speed = 2.2;
      view.current = v;
    });
    return () => { live = false; v?.destroy(); };
  }, [script, mine]);

  const [L, R] = mine === 0 ? names : [names[1], names[0]];
  const word = neutral && script.winner >= 0 ? `${names[script.winner].name} wins!` : WORDS[result][seed % WORDS[result].length];
  return (
    <div className="battle">
      <Scene place={placeFor(round)} />
      <canvas ref={canvas} aria-label={`${L.name} against ${R.name}`} role="img" />
      <div className="versus"><span className="who"><Sticker e={L.e} />{L.name}</span><span className={`who foe ${R.boss ? "boss" : ""}`}><span>{R.name}{R.past && <small>{R.past === "own" ? "your past team" : "another player's team"}</small>}</span><Sticker e={R.e} /></span></div>
      {!over && <div className="battle-tools">
        <Button onClick={() => { view.current.speed = fast ? 1 : 2.2; preferFast = !fast; setFast(!fast); }}>{fast ? "Normal speed" : "Speed up"}</Button>
        <Button onClick={() => view.current.skip()}>Skip</Button>
      </div>}
      {over && <div className={`verdict ${neutral ? "win" : result}`}>
        <h1>{word}</h1>
        {line && <p>{line(script.winner)}</p>}
        <Button tone="go" onClick={() => onDone(script.winner)} autoFocus>Next</Button>
      </div>}
    </div>
  );
}
