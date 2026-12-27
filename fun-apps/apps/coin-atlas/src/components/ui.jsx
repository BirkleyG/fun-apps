import { useEffect, useMemo, useRef, useState } from "react";
import { COUNTRIES, CONTINENTS, flag } from "../data/countries";
import { HISTORICAL } from "../data/historical";
import { useSheet } from "./motion";
import { faceOf } from "../data/currencies";
import { sampleFace } from "../lib/art";
import { issuerFromKey, isStandout, money, range, showYear } from "../lib/pieces";
import { useRates } from "../lib/rates";

const PATHS = {
  atlas: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18",
  cabinet: "M4 3h16v18H4zM4 9h16M4 15h16M10.5 6h3M10.5 12h3M10.5 18h3",
  scan: "M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8",
  review: "M7 3h14v14M3 7h14v14H3zM7 14l2.5 2.5L14 11",
  stats: "M3 21h18M6 21v-7M11 21V5M16 21V10M21 21v-4",
  gear: "M4 7h9M17 7h3M4 17h3M11 17h9M13 4h4v6h-4zM7 14h4v6H7z",
  back: "M15 4l-8 8 8 8", close: "M5 5l14 14M19 5L5 19", check: "M4 12.5l5.5 5.5L20 6.5", next: "M9 4l8 8-8 8",
  flip: "M4 9h13l-4-4M20 15H7l4 4", trash: "M4 6h16M9 6V3h6v3M6 6v15h12V6M10 10v7M14 10v7",
  pen: "M4 20l1-5L16 4l4 4L9 19zM13 7l4 4", image: "M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 5M15 8h2v2h-2z",
  torch: "M7 3h10v4l-3 4v10h-4V11L7 7zM7 7h10M12 13v2", search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5L21 21",
  plus: "M12 4v16M4 12h16", spark: "M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z",
  turn: "M20 12a8 8 0 1 1-2.6-5.9M20 3v5h-5", swap: "M8 4v13l-4-4M16 20V7l4 4",
  map: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15",
};
export const Icon = ({ name, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);

export const photoUrl = (p, side) => (p?.sample ? sampleFace(p.sample, side) : p?.url);

/** One side of a piece. Coins cropped by the scanner are trimmed to their rim. */
export function Face({ piece, side = "front", size, empty = true, turn }) {
  const p = piece.photos[side];
  const url = photoUrl(p, side);
  const round = p?.sample ? p.sample.kind !== "bill" : p?.round;
  const bill = piece.kind === "bill";
  if (!url) {
    if (!empty) return null;
    return (
      <span className={`face none ${bill ? "bill" : "disc"}`} style={{ "--s": size }}>
        <span>{side === "back" ? "Reverse not photographed" : "No photo"}</span>
      </span>
    );
  }
  const deg = turn ?? p.turn ?? 0; // how far the photo was turned to stand upright; the file itself is never changed
  const k = round ? (p.sample ? 1.064 : 1.13) : bill && Math.abs(Math.sin((deg * Math.PI) / 180)) > 0.7 ? 0.48 : 1;
  return (
    <span className={`face ${round ? "disc" : bill ? "bill" : "square"} ${p.sample ? "cut" : ""}`} style={{ "--s": size }}>
      <img src={url} alt={`${side === "front" ? "Front" : "Back"} of ${piece.name || "piece"}`} loading="lazy" draggable="false" style={deg || k !== 1 ? { transform: `rotate(${deg}deg) scale(${k})` } : undefined} />
    </span>
  );
}

export const IssuerName = ({ issuer, years }) =>
  issuer ? (
    <span className="issuer">
      {issuer.a2 && <span className="flag" aria-hidden="true">{flag(issuer)}</span>}
      {issuer.name}
      {issuer.type === "historical" && <em className="past">Historical{years && issuer.years ? `, ${issuer.years}` : ""}</em>}
    </span>
  ) : <span className="issuer unknown">Country unknown</span>;

export function Tile({ piece, onOpen }) {
  const oneSided = !!piece.photos.front !== !!piece.photos.back;
  return (
    <button className={`tile ${isStandout(piece) ? "standout" : ""}`} onClick={() => onOpen(piece)}>
      <span className="tile-face">
        <Face piece={piece} side={piece.photos.front || !piece.photos.back ? "front" : "back"} />
        {oneSided && <i className="half" title="Only one side photographed" />}
      </span>
      <b>{piece.name || "Untitled"}</b>
      <small>{piece.issuer?.name || "Unknown"} · {showYear(piece)}</small>
    </button>
  );
}

export const Value = ({ piece, value = piece.value }) =>
  value ? (
    <span className={`value ${isStandout({ value }) ? "standout" : ""}`}>
      <b>{range(value.low, value.high)}</b>
      <span>{value.basis}, {value.confidence} confidence</span>
      <i>Estimate</i>
    </span>
  ) : null;

/** What the piece still buys: its face value at today's exchange rate, for money that is still in use. */
export function Today({ piece }) {
  const face = faceOf(piece);
  const rates = useRates(!!face);
  const per = rates?.usd[face?.code.toLowerCase()];
  if (!per) return null;
  const worth = face.amount / per;
  const one = per >= 100 ? Math.round(per).toLocaleString("en-US") : per >= 1 ? per.toFixed(2) : per.toPrecision(3);
  const day = new Date(`${rates.date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return (
    <span className="value today">
      <b>{worth < 0.01 ? "Under 1¢" : money(worth)}</b>
      <span>face value today</span>
      <small>US$1 = {one} {face.code}, {day}</small>
    </span>
  );
}

export const Seg = ({ options, value, onChange, label }) => (
  <div className="seg" role="group" aria-label={label} style={{ "--n": options.length, "--i": options.findIndex(([v]) => v === value) }}>
    {options.map(([v, l]) => (
      <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>
    ))}
  </div>
);

const TALL = [0.94];
/** A sheet of paper over everything. Pull it down, tap outside or press Escape to put it away. */
export function Sheet({ title, onClose, children, foot }) {
  const { el: ref, body, leave, Grip } = useSheet({ detents: TALL, onClose });
  useEffect(() => {
    const before = document.activeElement;
    ref.current?.focus({ preventScroll: true });
    const key = (e) => e.key === "Escape" && leave();
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); before?.focus?.(); };
  }, []);
  return (
    <div className="scrim" onClick={(e) => e.target === e.currentTarget && leave()}>
      <section className="sheet paper" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        {Grip}
        <header><h2>{title}</h2><button className="icon" onClick={() => leave()} aria-label="Close"><Icon name="close" /></button></header>
        <div className="sheet-body" ref={body}>{children}</div>
        {foot && <footer>{foot}</footer>}
      </section>
    </div>
  );
}

const ALL = [
  ...COUNTRIES.map((c) => ({ key: `country:${c.id}`, name: c.name, sub: CONTINENTS[c.continent], flag: flag(c) })),
  ...HISTORICAL.map((h) => ({ key: `historical:${h.id}`, name: h.name, sub: `Historical, ${h.years}`, flag: "" })),
].sort((a, b) => a.name.localeCompare(b.name));
const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function IssuerPicker({ value, onChange }) {
  const [q, setQ] = useState(null);
  const chosen = issuerFromKey(value);
  const hits = useMemo(() => {
    const s = fold(q || "").trim();
    if (!s) return [];
    return ALL.filter((x) => fold(x.name).includes(s))
      .sort((a, b) => fold(b.name).startsWith(s) - fold(a.name).startsWith(s)).slice(0, 7);
  }, [q]);
  return (
    <div className="picker">
      <input id="f-issuer" autoComplete="off" placeholder="Start typing, e.g. Norway or USSR" value={q ?? chosen?.name ?? ""}
        onChange={(e) => setQ(e.target.value)} onFocus={(e) => e.target.select()}
        onKeyDown={(e) => { if (e.key === "Enter" && hits[0]) { e.preventDefault(); onChange(hits[0].key); setQ(null); } }}
        onBlur={() => setTimeout(() => setQ(null), 180)} />
      {q !== null && hits.length > 0 && (
        <ul>
          {hits.map((h) => (
            <li key={h.key}>
              <button type="button" onPointerDown={(e) => { e.preventDefault(); onChange(h.key); setQ(null); }}>
                <span>{h.flag} {h.name}</span><small>{h.sub}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const Field = ({ id, label, children, half }) => (
  <div className={`field ${half ? "half" : ""}`}><label htmlFor={`f-${id}`}>{label}</label>{children}</div>
);

export function PieceForm({ initial, title, action, onSave, onClose, people }) {
  const [f, setF] = useState(initial);
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? (e.target.type === "checkbox" ? e.target.checked : e.target.value) : e });
  const input = (k, props) => <input id={`f-${k}`} value={f[k]} onChange={set(k)} {...props} />;
  const ok = f.name.trim() && f.issuer;
  return (
    <Sheet title={title} onClose={onClose}
      foot={<button className="act" disabled={!ok} onClick={() => onSave(f)}>{ok ? action : "Needs a name and a country"}</button>}>
      <div className="form">
        <Seg label="Type" value={f.kind} onChange={set("kind")} options={[["coin", "Coin"], ["bill", "Banknote"]]} />
        <Field id="issuer" label="Country or historical state"><IssuerPicker value={f.issuer} onChange={set("issuer")} /></Field>
        <Field id="name" label="Name and denomination">{input("name", { placeholder: "2 Kroner" })}</Field>
        <Field id="year" label="Year" half>{input("year", { placeholder: "1957", inputMode: "text" })}</Field>
        <label className="tick half"><input type="checkbox" checked={f.circa} onChange={set("circa")} /><span>Uncertain, show as “c.”</span></label>
        <Field id="metal" label="Metal or paper">{input("metal", { placeholder: "Copper-nickel" })}</Field>
        <Field id="weight" label="Weight, g" half>{input("weight", { inputMode: "decimal" })}</Field>
        <Field id="diameter" label={f.kind === "bill" ? "Width, mm" : "Diameter, mm"} half>{input("diameter", { inputMode: "decimal" })}</Field>
        <Field id="blurb" label="History"><textarea id="f-blurb" rows="4" value={f.blurb} onChange={set("blurb")} placeholder="What makes it notable" /></Field>
        <Field id="notes" label="Your notes"><textarea id="f-notes" rows="2" value={f.notes} onChange={set("notes")} placeholder="Where it came from, e.g. Dad’s trip, 1994" /></Field>
        <Field id="low" label="Value from, US$" half>{input("low", { inputMode: "decimal" })}</Field>
        <Field id="high" label="to, US$" half>{input("high", { inputMode: "decimal" })}</Field>
        <Field id="basis" label="Kind of value">
          <select id="f-basis" value={f.basis} onChange={set("basis")}>{["face value", "melt value", "collector estimate"].map((b) => <option key={b}>{b}</option>)}</select>
        </Field>
        {people.length > 1 && (
          <Field id="byId" label="Added by">
            <select id="f-byId" value={f.byId} onChange={set("byId")}>
              {!people.some((p) => p.id === f.byId) && <option value={f.byId}>As recorded</option>}
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
        )}
      </div>
    </Sheet>
  );
}
