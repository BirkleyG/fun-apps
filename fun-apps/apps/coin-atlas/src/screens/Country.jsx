import { useEffect, useMemo, useRef, useState } from "react";
import { useSheet } from "../components/motion";
import { Face, Icon, Seg, Tile } from "../components/ui";
import { BY_ID, flag } from "../data/countries";
import { HIST_BY_ID } from "../data/historical";
import { historyOf } from "../lib/history";
import { issuerKey, range, showYear, yearNumber } from "../lib/pieces";

const DETENTS = [0.6, 0.93];
const wide = window.matchMedia("(min-width: 861px)");

/** A country, or a state that is gone. The strip at the top steps through everything the land has been. */
export default function Country({ place, onPlace, pieces, onClose, onOpen, onScan, showValue }) {
  const [view, setView] = useState("grid");
  const [type, id] = place.split(":");
  const h = type === "historical" ? HIST_BY_ID.get(id) : null;
  const c = h ? null : BY_ID.get(Number(id));
  // Keep the strip on the land it was opened from while stepping through its past.
  const land = useRef(h ? h.home : Number(id));
  if (h ? !h.applies.includes(land.current) : land.current !== Number(id)) land.current = h ? h.home : Number(id);
  const now = BY_ID.get(land.current);
  const ages = useMemo(() => historyOf(land.current), [land.current]);
  const count = (key) => pieces.filter((p) => issuerKey(p.issuer) === key).length;
  const name = h?.name || c?.name || "Unmapped territory";

  const mine = useMemo(() => pieces.filter((p) => issuerKey(p.issuer) === place), [pieces, place]);
  const dated = mine.filter((p) => yearNumber(p.year) !== null).sort((a, b) => yearNumber(a.year) - yearNumber(b.year));
  const valued = mine.filter((p) => p.value);
  const older = h ? [] : ages.filter((a) => count(`historical:${a.id}`));

  const [side, setSide] = useState(wide.matches);
  useEffect(() => { const f = () => setSide(wide.matches); wide.addEventListener("change", f); return () => wide.removeEventListener("change", f); }, []);
  const { el, body, full, leave, stay, Grip } = useSheet({ detents: DETENTS, onClose, enabled: !side });
  useEffect(stay, [place]);

  const strip = useRef(null);
  useEffect(() => { // not scrollIntoView: that would also drag the whole screen along
    const on = strip.current?.querySelector("[aria-pressed=true], [aria-current]");
    if (on) strip.current.scrollTo({ left: on.offsetLeft - (strip.current.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [place]);

  return (
    <section className="country" aria-label={name}>
      <button className="icon float" onClick={() => leave()} aria-label="Back to the map"><Icon name="back" /></button>
      <div className={`country-panel paper ${full || side ? "full" : ""}`} ref={el}>
        {!side && Grip}
        {ages.length > 0 && now && (
          <div className="ages" ref={strip} role="group" aria-label={`History of ${now.name}`}>
            {[{ key: `country:${now.id}`, name: now.name, years: "Today" }, ...ages.map((a) => ({ key: `historical:${a.id}`, name: a.name, years: a.years }))].map((a) => (
              <button key={a.key} aria-pressed={a.key === place} className={count(a.key) ? "got" : ""} onClick={() => onPlace(a.key)}><b>{a.name}</b><span>{a.years}</span></button>
            ))}
          </div>
        )}
        <div className="country-body" ref={body}>
        <header>
          <h2>{c && <span className="flag">{flag(c)}</span>}{name}</h2>
          <p>
            {h && <>{h.years}. </>}
            {mine.length ? <><b>{mine.length}</b> {mine.length === 1 ? "piece" : "pieces"} in the collection.</> : older.length ? `Nothing modern yet, only ${older.map((a) => a.name).join(" and ")}.` : "Not in the collection yet."}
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
        {mine.length > 0 && (view === "grid"
          ? <div className="grid">{mine.map((p) => <Tile key={p.key} piece={p} onOpen={onOpen} />)}</div>
          : (
            <ul className="rows">
              {mine.map((p) => <li key={p.key}><button onClick={() => onOpen(p)}><Face piece={p} /><b>{p.name}</b><small>{showYear(p)}</small></button></li>)}
            </ul>
          ))}
        {h && h.applies.length > 1 && (
          <div className="now">
            <h3>The same land today</h3>
            <div>{h.applies.map((i) => BY_ID.get(i)).filter(Boolean).map((k) => <button key={k.id} className={count(`country:${k.id}`) ? "got" : ""} onClick={() => onPlace(`country:${k.id}`)}>{flag(k)} {k.name}</button>)}</div>
          </div>
        )}
        <button className="act ghost" onClick={onScan}><Icon name="scan" />Scan something from {name}</button>
        </div>
      </div>
    </section>
  );
}
