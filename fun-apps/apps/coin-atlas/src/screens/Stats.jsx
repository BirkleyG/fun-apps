import { useMemo } from "react";
import { Face, IssuerName } from "../components/ui";
import { BY_ID, CONTINENTS, COUNTRIES } from "../data/countries";
import { countryIssuer, isStandout, range, showYear, summary, yearNumber } from "../lib/pieces";

const tally = (list, f) => {
  const m = new Map();
  list.forEach((x) => { const k = f(x); if (k) m.set(k, (m.get(k) || 0) + 1); });
  return [...m].sort((a, b) => b[1] - a[1]);
};
const family = (p) => {
  const m = p.metal.toLowerCase();
  if (p.kind === "bill") return "Paper and polymer";
  if (!m) return "";
  if (/bimetal|ring/.test(m)) return "Bimetallic";
  if (/gold(?!en| colou?r)/.test(m) && !/nordic/.test(m)) return "Gold";
  if (/silver/.test(m) && !/nickel.silver/.test(m)) return "Silver";
  if (/nickel/.test(m)) return "Copper-nickel";
  if (/brass|alumini?um.bronze|nordic/.test(m)) return "Brass";
  if (/bronze|copper/.test(m)) return "Bronze and copper";
  if (/alumin/.test(m)) return "Aluminium";
  if (/steel|iron|zinc/.test(m)) return "Steel and zinc";
  return "Other";
};

const Bars = ({ rows, max = Math.max(...rows.map((r) => r[1])), of, onRow }) => (
  <ul className="bars">
    {rows.map(([name, n, total, id]) => {
      const inner = (<><span>{name}</span><i><b style={{ width: `${(n / (of ? total : max)) * 100}%` }} /></i><em>{of ? `${n} / ${total}` : n}</em></>);
      return <li key={name}>{onRow && id ? <button onClick={() => onRow(id)}>{inner}</button> : inner}</li>;
    })}
  </ul>
);

export default function Stats({ pieces, showValue, onOpen, onCountry }) {
  const s = useMemo(() => {
    const sum = summary(pieces);
    const dated = pieces.filter((p) => yearNumber(p.year) !== null).sort((a, b) => yearNumber(a.year) - yearNumber(b.year));
    const valued = pieces.filter((p) => p.value).sort((a, b) => b.value.high - a.value.high);
    const byIssuer = new Map();
    pieces.forEach((p) => { if (p.issuer) { const k = `${p.issuer.type}${p.issuer.id}`; const r = byIssuer.get(k) || [p.issuer.name, 0, 0, p.issuer.home]; r[1] += 1; byIssuer.set(k, r); } });
    const lit = new Set([...sum.issuers.values()].filter((i) => i.type === "country").map((i) => i.id));
    const cover = Object.entries(CONTINENTS).map(([k, name]) => {
      const all = COUNTRIES.filter((c) => c.continent === k);
      return [name, all.filter((c) => lit.has(c.id)).length, all.length];
    });
    let eras = [];
    if (dated.length) {
      const last = Math.floor(yearNumber(dated.at(-1).year) / 10) * 10;
      const from = Math.max(Math.floor(yearNumber(dated[0].year) / 10) * 10, last - 110);
      for (let d = from; d <= last; d += 10) eras.push([d, dated.filter((p) => Math.floor(yearNumber(p.year) / 10) * 10 === d).length]);
      const before = dated.filter((p) => yearNumber(p.year) < from).length;
      if (before) eras = [[`Pre-${from}`, before], ...eras];
    }
    return { sum, dated, valued, issuers: [...byIssuer.values()].sort((a, b) => b[1] - a[1]), lit, cover, eras, metals: tally(pieces, family), people: tally(pieces, (p) => p.by), notes: pieces.filter((p) => p.kind === "bill").length };
  }, [pieces]);

  if (!pieces.length) return <section className="page stats"><header className="title"><h1>Stats</h1></header><p className="nothing">There will be something to count after the first scan.</p></section>;
  const top = Math.max(...s.eras.map((e) => e[1]), 1);
  const One = ({ label, p, extra }) => (
    <button className="one" onClick={() => onOpen(p)}><Face piece={p} /><span><small>{label}</small><b>{p.name}</b><IssuerName issuer={p.issuer} /><em>{extra}</em></span></button>
  );
  return (
    <section className="page stats">
      <header className="title"><h1>Stats</h1></header>
      <div className="hero">
        <b>{s.sum.items}</b><span>{s.sum.items - s.notes} coins and {s.notes} {s.notes === 1 ? "banknote" : "banknotes"} from {s.sum.countries} {s.sum.countries === 1 ? "issuer" : "issuers"}</span>
      </div>
      {s.dated.length > 0 && <One label="Oldest" p={s.dated[0]} extra={showYear(s.dated[0])} />}
      {showValue && s.valued.length > 0 && <One label={isStandout(s.valued[0]) ? "Standout" : "Most valuable"} p={s.valued[0]} extra={`${range(s.valued[0].value.low, s.valued[0].value.high)}, estimate`} />}
      <h2>How much of the world is lit</h2>
      <p className="hint">{s.lit.size} of {BY_ID.size} countries and territories on the map.</p>
      <Bars rows={s.cover} of />
      {s.eras.length > 0 && (
        <>
          <h2>By decade</h2>
          <div className="eras" role="img" aria-label={s.eras.map(([d, n]) => `${d}: ${n}`).join(", ")}>
            {s.eras.map(([d, n]) => <div key={d}><em>{n || ""}</em><i style={{ height: `${(n / top) * 100}%` }} /><span>{typeof d === "number" ? `’${String(d).slice(-2)}` : d}</span></div>)}
          </div>
          <p className="hint">{s.eras[0][0]}{typeof s.eras[0][0] === "number" ? "s" : ""} to {s.eras.at(-1)[0]}s{pieces.length > s.dated.length ? `. ${pieces.length - s.dated.length} undated.` : ""}</p>
        </>
      )}
      <h2>By country</h2>
      <Bars rows={s.issuers.slice(0, 10)} onRow={onCountry} />
      {s.metals.length > 0 && <><h2>By metal</h2><Bars rows={s.metals} /></>}
      {s.people.length > 1 && <><h2>Who added them</h2><Bars rows={s.people} /></>}
      {showValue && s.sum.valued > 0 && <><h2>Estimated value</h2><p className="total">{range(s.sum.low, s.sum.high)}</p><p className="hint">Added up from {s.sum.valued} estimated ranges. Condition cannot be judged from a photo, so treat this as a rough guide.</p></>}
    </section>
  );
}
