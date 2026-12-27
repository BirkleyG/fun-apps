import { useEffect, useRef, useState } from "react";
import Turner from "../components/Turner";
import { Face, Icon, IssuerName, PieceForm, Today, Value } from "../components/ui";
import { formToItem, issuerFields, issuerFromKey, issuerKey, showYear, toForm } from "../lib/pieces";
import { HIST_BY_ID } from "../data/historical";

const EDGE = [-4, -3, -2, -1, 0, 1, 2, 3, 4];

/** Turn it in your fingers: drag spins it with weight, letting go settles on a side. */
function Turntable({ piece, onAdd, onTurn }) {
  const body = useRef(null);
  const s = useRef({ a: piece.photos.front && piece.photos.back ? -360 : 0, v: 0, rest: 0, tilt: 0 });
  const [side, setSide] = useState("front");
  const single = !(piece.photos.front && piece.photos.back);
  useEffect(() => {
    let raf;
    let prev = 0;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm) s.current.a = 0;
    const tick = (t) => {
      const dt = Math.min(0.04, (t - (prev || t)) / 1000);
      prev = t;
      const q = s.current;
      if (!q.held) {
        q.v += ((q.rest - q.a) * 46 - q.v * 7.5) * dt;
        q.a += q.v * dt;
        q.tilt *= 1 - dt * 6;
      }
      body.current.style.transform = `rotateX(${q.tilt}deg) rotateY(${q.a}deg)`;
      body.current.style.setProperty("--sheen", `${50 + Math.sin((q.a * Math.PI) / 180) * 130}%`);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const settle = (rest) => {
    s.current.rest = rest;
    setSide(((Math.round(rest / 180) % 2) + 2) % 2 ? "back" : "front");
  };
  const drag = {
    onPointerDown: (e) => { e.currentTarget.setPointerCapture(e.pointerId); Object.assign(s.current, { held: true, x: e.clientX, y: e.clientY, moved: 0, v: 0, t: e.timeStamp }); },
    onPointerMove: (e) => {
      const q = s.current;
      if (!q.held) return;
      const dx = e.clientX - q.x;
      const dt = Math.max(8, e.timeStamp - q.t) / 1000;
      q.a += dx * 0.75;
      q.v = q.v * 0.5 + ((dx * 0.75) / dt) * 0.5;
      q.tilt = Math.max(-22, Math.min(22, q.tilt - (e.clientY - q.y) * 0.2));
      q.moved += Math.abs(dx);
      Object.assign(q, { x: e.clientX, y: e.clientY, t: e.timeStamp });
    },
    onPointerUp: () => {
      const q = s.current;
      q.held = false;
      if (q.moved < 5) settle(q.rest + 180);
      else settle(Math.round((q.a + q.v * 0.22) / 180) * 180);
    },
  };
  drag.onPointerCancel = drag.onPointerUp;
  const disc = piece.kind === "coin" && ["front", "back"].every((k) => { const p = piece.photos[k]; return !p || p.sample || p.round; }) && (piece.photos.front || piece.photos.back);
  return (
    <div className="stage">
      <div className={`turn ${piece.kind} ${disc ? "disc" : ""} ${piece.photos.front?.sample?.hole ? "pierced" : ""}`} {...drag} role="img" aria-label={`Photo of ${piece.name}. Drag to turn it over.`}>
        <div className="turn-body" ref={body}>
          {disc && !single && EDGE.map((z) => <i key={z} className="rim" style={{ transform: `translateZ(${z}px)` }} />)}
          <div className="side a"><Face piece={piece} side="front" /></div>
          <div className="side b"><Face piece={piece} side="back" /></div>
        </div>
      </div>
      <div className="stage-foot">
        <button className="text" onClick={() => settle(s.current.rest + 180)}><Icon name="flip" size={18} />{side === "front" ? "Front" : "Reverse"}</button>
        {(piece.photos.front || piece.photos.back) && <button className="text" onClick={onTurn}><Icon name="turn" size={18} />Rotate</button>}
        {single && <button className="text" onClick={onAdd}><Icon name="scan" size={18} />Add {piece.photos.front ? "the reverse" : piece.photos.back ? "the front" : "photos"}</button>}
      </div>
    </div>
  );
}

export default function Item({ piece, people, store, onClose, onCountry, onAddSide, onRetake, showValue, agent, say }) {
  const [edit, setEdit] = useState(false);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState("");
  const [turning, setTurning] = useState(false);
  const { entry } = piece;
  const put = (item, extra = {}) => store.put({ ...entry, ...extra, items: entry.items.map((i) => (i.id === piece.itemId ? item : i)) });
  const stored = entry.items.find((i) => i.id === piece.itemId);

  const save = async (form) => {
    const who = people.find((p) => p.id === form.byId);
    const issuer = issuerFromKey(form.issuer) || piece.issuer;
    try {
      await put(formToItem(form, stored), {
        ...(form.issuer !== toForm(piece).issuer ? issuerFields(issuer) : {}),
        ...(who ? { contributorId: who.id, contributorName: who.name, contributor: who.name } : {}),
      });
      setEdit(false);
    } catch { say("Not saved. Check the connection and try again."); }
  };
  const remove = async () => {
    try {
      const items = entry.items.filter((i) => i.id !== piece.itemId);
      await (items.length ? store.put({ ...entry, items }) : store.remove(entry.id));
      onClose();
    } catch { say("Not removed. Check the connection and try again."); }
  };
  const ask = async (what, run) => {
    setBusy(what);
    try { await put({ ...stored, ...(await run()) }); } catch (e) { say(e.message); }
    setBusy("");
  };

  const thin = !piece.blurb || !piece.value || !piece.metal;
  return (
    <section className="page item" aria-label={piece.name}>
      <header className="bar">
        <button className="icon" onClick={onClose} aria-label="Back"><Icon name="back" /></button>
        <button className="icon" onClick={() => setEdit(true)} aria-label="Edit"><Icon name="pen" /></button>
      </header>
      <Turntable piece={piece} onAdd={onAddSide} onTurn={() => setTurning(true)} />
      <article className="label paper">
        <button className="label-issuer" onClick={() => piece.issuer && onCountry(HIST_BY_ID.has(piece.issuer.id) ? issuerKey(piece.issuer) : piece.issuer.home)}><IssuerName issuer={piece.issuer} years /></button>
        <h2>{piece.name || "Untitled"}</h2>
        <p className="label-year">{showYear(piece)}</p>
        {piece.blurb && <p className="blurb">{piece.blurb}</p>}
        {piece.facts.map((f) => <p className="blurb" key={f}>{f}</p>)}
        <p className="specs">
          {[piece.kind === "bill" ? "Banknote" : "Coin", piece.metal, piece.weight && `${piece.weight} g`, piece.diameter && `${piece.diameter} mm`].filter(Boolean).join(" · ")}
        </p>
        {showValue && piece.value && <Value piece={piece} />}
        {showValue && <Today piece={piece} />}
      </article>
      <div className="below">
        {piece.notes && <p className="note">{piece.notes}</p>}
        {piece.by && <p className="hint">Added by {piece.by}</p>}
        {agent && thin && <button className="act ghost" disabled={!!busy} onClick={() => ask("research", () => agent.research(piece, stored))}><Icon name="spark" />{busy === "research" ? "Looking into it" : "Fill in what’s missing"}</button>}
        {agent && !thin && <button className="act ghost" disabled={!!busy} onClick={() => ask("fact", async () => ({ facts: [...piece.facts, await agent.fact(piece)] }))}><Icon name="spark" />{busy === "fact" ? "Looking into it" : "Tell me something else about it"}</button>}
        <div className="more">
          <button onClick={onRetake} disabled={!!busy}><Icon name="scan" size={18} />Photograph again</button>
          {agent && <button disabled={!!busy} onClick={() => ask("again", () => agent.again(piece, stored))}><Icon name="spark" size={18} />{busy === "again" ? "Looking again" : "Re-estimate"}</button>}
        </div>
        <button className="text danger" onClick={() => (sure ? remove() : setSure(true))} onBlur={() => setSure(false)}><Icon name="trash" size={18} />{sure ? "Tap again to remove it for good" : "Remove from the collection"}</button>
      </div>
      {turning && <Turner piece={piece} onClose={() => setTurning(false)} onSave={(photos) => { setTurning(false); put({ ...stored, photos }).catch(() => say("Not saved. Check the connection and try again.")); }} />}
      {edit && <PieceForm title="Edit record" action="Save" initial={toForm(piece)} people={people} onSave={save} onClose={() => setEdit(false)} />}
    </section>
  );
}
