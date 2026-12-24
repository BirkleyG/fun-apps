import { useState } from "react";
import { Icon } from "../components/ui";
import { LEVELS, range } from "../lib/pieces";

export default function Home({ sum, flat, onFlat, showValue, onSettings, queue, sample, onScan, onReview, onSignIn }) {
  const [key, setKey] = useState(false);
  return (
    <div className="home">
      <header>
        <h1>Coin Atlas</h1>
        <div>
          <button className="icon" onClick={onFlat} aria-label={flat ? "Show the globe" : "Unroll into a flat map"}><Icon name={flat ? "atlas" : "map"} /></button>
          <button className="icon" onClick={onSettings} aria-label="Settings"><Icon name="gear" /></button>
        </div>
      </header>
      <dl className="counter">
        <div><dd>{sum.countries}</dd><dt>{sum.countries === 1 ? "country lit" : "countries lit"}</dt></div>
        <div><dd>{sum.items}</dd><dt>{sum.items === 1 ? "piece" : "pieces"}</dt></div>
        {showValue && sum.valued > 0 && <div className="quiet"><dd>{range(sum.low, sum.high)}</dd><dt>estimated</dt></div>}
      </dl>
      <div className="home-foot">
        {sample && <button className="strip" onClick={onSignIn}>You are looking at a sample cabinet<b>Leave</b></button>}
        {queue > 0
          ? <button className="strip hot" onClick={onReview}>{queue} waiting for review<b>Open</b></button>
          : sum.items === 0 && <button className="strip hot" onClick={onScan}>The world is dark. Scan your first coin.<b>Scan</b></button>}
        <div className="legend">
          <button onClick={() => setKey(!key)} aria-expanded={key}>
            {LEVELS.map((l) => <i key={l.level} className={`swatch l${l.level}`} />)}
            {!key && <span>What the paint means</span>}
          </button>
          {key && (
            <ol>
              {LEVELS.map((l, i) => (
                <li key={l.level}><i className={`swatch l${l.level}`} /><b>{l.name}</b><span>{LEVELS[i + 1] ? `${l.from}–${LEVELS[i + 1].from - 1}` : `${l.from}+`} pieces</span></li>
              ))}
              <li><i className="swatch hatch" /><b>Hatched</b><span>historical state only</span></li>
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
