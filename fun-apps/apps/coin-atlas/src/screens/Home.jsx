import { Icon, Seg } from "../components/ui";
import { MOMENTS, statesAt } from "../lib/history";
import { range } from "../lib/pieces";

export default function Home({ sum, flat, onFlat, past, onPast, moment, onMoment, held, showValue, onSettings, queue, sample, onScan, onReview, onSignIn }) {
  const states = statesAt(moment);
  const got = states.filter((h) => held.has(h.id)).length;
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
        {sample && !past && <button className="strip" onClick={onSignIn}>You are looking at a sample cabinet<b>Leave</b></button>}
        {queue > 0
          ? <button className="strip hot" onClick={onReview}>{queue} waiting for review<b>Open</b></button>
          : sum.items === 0 && <button className="strip hot" onClick={onScan}>The world is dark. Scan your first piece.<b>Scan</b></button>}
        {past && (
          <div className="moment">
            <button className="icon" disabled={moment === 0} onClick={() => onMoment(moment - 1)} aria-label="Earlier"><Icon name="back" /></button>
            <p aria-live="polite"><b>{MOMENTS[moment]}</b><span>{got} of {states.length} {states.length === 1 ? "state" : "states"} collected</span></p>
            <button className="icon" disabled={moment === MOMENTS.length - 1} onClick={() => onMoment(moment + 1)} aria-label="Later"><Icon name="next" /></button>
          </div>
        )}
        <Seg label="Map" value={past ? "past" : "today"} onChange={(v) => onPast(v === "past")} options={[["today", "By country"], ["past", "Historical"]]} />
      </div>
    </div>
  );
}
