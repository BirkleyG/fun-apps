import { useMemo, useState } from "react";
import { Face, Icon, IssuerName, Seg, Tile } from "../components/ui";
import { BY_ID, flag } from "../data/countries";
import { LEVELS, levelOf, range, showYear, yearNumber } from "../lib/pieces";
import { HISTORICAL } from "../data/historical";

export default function Country({ id, pieces, onClose, onOpen, onScan, showValue }) {
  const [view, setView] = useState("grid");
  const c = BY_ID.get(id);
  const mine = useMemo(() => pieces.filter((p) => p.issuer?.ids.includes(id)), [pieces, id]);
  const own = mine.filter((p) => p.issuer.type === "country");
  const past = mine.filter((p) => p.issuer.type === "historical");
  const dated = mine.filter((p) => yearNumber(p.year) !== null).sort((a, b) => yearNumber(a.year) - yearNumber(b.year));
  const valued = mine.filter((p) => p.value);
  const next = LEVELS.find((l) => l.from > mine.length);
  const were = HISTORICAL.filter((h) => h.applies.includes(id) && !past.some((p) => p.issuer.id === h.id));

  const group = (list) =>
    view === "grid"
      ? <div className="grid">{list.map((p) => <Tile key={p.key} piece={p} onOpen={onOpen} />)}</div>
      : (
        <ul className="rows">
          {list.map((p) => (
            <li key={p.key}><button onClick={() => onOpen(p)}><Face piece={p} /><b>{p.name}</b><small>{showYear(p)}</small></button></li>
          ))}
        </ul>
      );

  return (
    <section className="country" aria-label={c?.name}>
      <button className="icon float" onClick={onClose} aria-label="Back to the map"><Icon name="back" /></button>
      <div className="country-panel">
        <header>
          <h2>{c && <span className="flag">{flag(c)}</span>}{c?.name || "Unmapped territory"}</h2>
          <p>
            {mine.length === 0 ? "Nothing from here yet." : (
              <><b>{mine.length}</b> {mine.length === 1 ? "piece" : "pieces"}, {LEVELS[levelOf(mine.length) - 1].look}{next ? `. ${next.from - mine.length} more for ${next.look}.` : "."}</>
            )}
          </p>
        </header>
        {mine.length > 0 && (
          <dl className="facts">
            {dated.length > 0 && <div><dt>Oldest</dt><dd>{showYear(dated[0])}</dd></div>}
            {dated.length > 1 && <div><dt>Newest</dt><dd>{showYear(dated.at(-1))}</dd></div>}
            {showValue && valued.length > 0 && <div><dt>Estimated value</dt><dd>{range(valued.reduce((s, p) => s + p.value.low, 0), valued.reduce((s, p) => s + p.value.high, 0))}</dd></div>}
          </dl>
        )}
        {mine.length > 3 && <Seg label="Layout" value={view} onChange={setView} options={[["grid", "Grid"], ["list", "List"]]} />}
        {own.length > 0 && group(own)}
        {[...new Set(past.map((p) => p.issuer.id))].map((h) => {
          const list = past.filter((p) => p.issuer.id === h);
          return <div key={h} className="era"><h3><IssuerName issuer={list[0].issuer} years /></h3>{group(list)}</div>;
        })}
        {were.length > 0 && <p className="hint">Also look for {were.map((h) => `${h.name} (${h.years})`).join(", ")}.</p>}
        <button className="act ghost" onClick={onScan}><Icon name="scan" />Scan something from {c?.name || "here"}</button>
      </div>
    </section>
  );
}
