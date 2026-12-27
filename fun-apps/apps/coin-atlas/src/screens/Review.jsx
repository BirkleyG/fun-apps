import { useEffect, useRef, useState } from "react";
import { project, tracker } from "../lib/motion";
import Turner from "../components/Turner";
import { Face, Icon, IssuerName, PieceForm, Sheet, Today } from "../components/ui";
import { findIssuer, guessToForm, issuerFromKey, range, showYear, toForm } from "../lib/pieces";

export const SURE = 0.85;
export const isSure = (p) => !!p.guess && p.guess.confidence >= SURE && !!p.guess.name && !!findIssuer(p.guess.issuer_code, p.guess.issuer_name);
export const formFor = (p) => (p.guess ? guessToForm(p.guess, toForm(p)) : toForm(p));

const Match = ({ guess }) => {
  const n = guess.confidence >= SURE ? 3 : guess.confidence >= 0.6 ? 2 : 1;
  return <span className={`match m${n}`}><i /><i /><i />{["", "Needs your eye", "Likely", "Strong match"][n]}</span>;
};

function Card({ p, form, onPick, showValue, waiting, onAsk, canAsk }) {
  const g = waiting ? null : p.guess; // while it looks again, the old answer is no answer
  const issuer = issuerFromKey(form.issuer);
  const options = g && g.confidence < SURE && g.alternatives.length ? [{ name: g.name, issuer_code: g.issuer_code, issuer_name: g.issuer_name, year: g.year, reason: g.doubt || "Best guess" }, ...g.alternatives] : null;
  const low = Number(form.low);
  const high = Number(form.high);
  return (
    <>
      <div className={`duo ${form.kind}`}>
        <Face piece={{ ...p, kind: form.kind }} side="front" /><Face piece={{ ...p, kind: form.kind }} side="back" />
        {waiting && <i className="sweep" />}
      </div>
      <div className="slip paper">
        {g ? (
          <>
            <Match guess={g} />
            {options ? (
              <div className="options" role="radiogroup" aria-label="Which is it?">
                {options.map((o, i) => {
                  const is = findIssuer(o.issuer_code, o.issuer_name);
                  const on = form.name === o.name && form.year === o.year && issuer?.id === is?.id;
                  return (
                    <button key={i} role="radio" aria-checked={on} onClick={() => onPick({ ...form, name: o.name, year: o.year, issuer: is ? `${is.type}:${is.id}` : "", ...(i ? { blurb: "", low: "", high: "", metal: "", weight: "", diameter: "", circa: false } : guessToForm(g, form)) })}>
                      <b>{o.name}</b><span>{is?.name || o.issuer_name}, {o.year || "undated"}</span><small>{o.reason}</small>
                    </button>
                  );
                })}
              </div>
            ) : (
              <>
                <h2>{form.name || "Unnamed"}</h2>
                <p className="where"><IssuerName issuer={issuer} /> <span>{showYear(form)}</span></p>
                {g.doubt && <p className="doubt">{g.doubt}</p>}
                {form.blurb && <p className="blurb">{form.blurb}</p>}
                {showValue && form.high !== "" && <p className="worth">{range(low, high)} <i>estimate</i></p>}
                {showValue && <Today piece={{ name: form.name, year: form.year, issuer }} />}
              </>
            )}
          </>
        ) : p.sending ? (
          <><h2 className="thinking">Saving the new photos</h2><p className="where">They take the place of the old ones.</p></>
        ) : waiting ? (
          <><h2 className="thinking">{p.agent?.status === "waiting" ? "With your agent" : "Identifying"}</h2><p className="where">{p.agent?.status === "waiting" ? "It will appear here once your agent answers." : "Reading the legend, the date and the design."}</p></>
        ) : (
          <>
            <h2>What is it?</h2>
            <p className="where">{p.agent?.error || "Add the name and country, or connect an agent in Settings to have it done for you."}</p>
            {canAsk && <button className="text" onClick={onAsk}><Icon name="spark" size={18} />Try again</button>}
          </>
        )}
      </div>
    </>
  );
}

/** Ask once more, with whatever the owner knows that the photos do not show. */
function Again({ p, hint, onAsk, onRetake, onClose }) {
  const [said, setSaid] = useState(hint);
  return (
    <Sheet title="Look again" onClose={onClose}
      foot={<button className="act" onClick={() => onAsk(said.trim())}><Icon name="spark" />Re-estimate</button>}>
      <div className="form">
        <div className="field">
          <label htmlFor="f-said">What do you know about it?</label>
          <textarea id="f-said" rows="4" maxLength={400} value={said} onChange={(e) => setSaid(e.target.value)} placeholder="Mongolia, 10,000 tögrög. In very good condition." />
        </div>
        <p className="hint">Optional. The country, the year or its condition all help the estimate.</p>
        <button className="act ghost" onClick={() => onRetake(said.trim())}><Icon name="scan" />Take new photos first</button>
      </div>
    </Sheet>
  );
}

export default function Review({ queue, incoming, people, showValue, isWaiting, canAsk, onAsk, onFile, onFileAll, onDiscard, onRetake, onAgain, onTurn, onClose, onScan, filed }) {
  const [order, setOrder] = useState([]); // skipped pieces go to the back
  const [forms, setForms] = useState({});
  const [edit, setEdit] = useState(false);
  const [leave, setLeave] = useState(null);
  const [more, setMore] = useState(false);
  const [sheet, setSheet] = useState(null); // "turn" | "again"
  const top = useRef(null);
  const drag = useRef(null);

  const list = [...queue].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  const p = list[0];
  const form = p && (forms[p.key] || formFor(p));
  const waiting = p && isWaiting(p);
  const ready = form && !waiting && form.name.trim() && form.issuer;
  const sure = list.filter((q) => isSure(q) && !isWaiting(q));
  // A new look at a piece starts from nothing: what was picked before belonged to the old answer.
  const afresh = () => { setMore(false); setSheet(null); const { [p.key]: _, ...rest } = forms; setForms(rest); };
  const told = p && (p.entry.said || (forms[p.key] ? [form.name, issuerFromKey(form.issuer)?.name, form.year].filter(Boolean).join(", ") : ""));

  useEffect(() => { setLeave(null); setMore(false); setSheet(null); if (top.current) { top.current.style.transition = "none"; top.current.style.transform = ""; } }, [p?.key]);

  const go = (dir, then) => {
    if (leave) return;
    setLeave(dir);
    const el = top.current;
    const b = el?.querySelector(".duo")?.getBoundingClientRect();
    if (el) {
      el.style.transition = "transform .24s cubic-bezier(.5,0,.9,.5), opacity .24s";
      el.style.transform = dir === "file" ? "translateY(-70%) scale(.3)" : "translateX(-115%) rotate(-7deg)";
      el.style.opacity = "0";
    }
    setTimeout(() => { if (el) el.style.opacity = ""; then(b && { x: b.left + b.width / 2, y: b.top + b.height / 3 }); }, 200);
  };
  const confirm = () => (waiting ? undefined : ready ? go("file", (from) => onFile(p, form, from)) : setEdit(true));
  const skip = () => (list.length > 1 ? go("skip", () => setOrder([...order.filter((k) => k !== p.key), p.key])) : top.current && (top.current.style.transform = ""));

  const swipe = {
    onPointerDown: (e) => { if (!e.target.closest("button")) drag.current = { x: e.clientX, y: e.clientY, on: false, id: e.pointerId, track: tracker() }; },
    onPointerMove: (e) => {
      const d = drag.current;
      if (!d || leave) return;
      const dx = e.clientX - d.x;
      if (!d.on && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - d.y)) { d.on = true; e.currentTarget.setPointerCapture(d.id); }
      if (!d.on) return;
      d.dx = dx;
      d.track.add(e.clientX, e.clientY, e.timeStamp);
      top.current.style.transition = "none";
      top.current.style.transform = `translateX(${dx}px) rotate(${dx / 28}deg)`;
      top.current.dataset.lean = dx > 60 ? "file" : dx < -60 ? "skip" : "";
    },
    onPointerUp: (e) => {
      const d = drag.current;
      drag.current = null;
      if (!d?.on) return;
      top.current.dataset.lean = "";
      // Judge the swipe by where it was heading, so a quick flick is enough.
      const aim = e.type === "pointercancel" ? 0 : d.dx + project(d.track.speed(e.timeStamp)[0]) * 0.5;
      if (aim > 110 && d.dx > 16 && ready) return confirm();
      if (aim < -110 && d.dx < -16 && list.length > 1) return skip();
      top.current.style.transition = "transform .5s var(--spring)";
      top.current.style.transform = "";
      if (aim > 110 && !waiting) setEdit(true);
      return undefined;
    },
  };
  swipe.onPointerCancel = swipe.onPointerUp;

  return (
    <section className="review" aria-label="Review queue">
      <header className="review-top">
        <button className="icon" onClick={onClose} aria-label="Back to the map"><Icon name="close" /></button>
        <p>{list.length ? <><b>{list.length}</b> to review{incoming ? `, ${incoming} arriving` : ""}</> : incoming ? `${incoming} arriving` : "All clear"}</p>
        <span className="icon" />
      </header>
      <div className="review-body">
        {p ? (
          <>
            <div className="stack">
              {list[2] && <div className="card under two" />}
              {list[1] && <div className="card under one" />}
              <div className="card" ref={top} key={p.key} {...swipe}>
                <Card p={p} form={form} showValue={showValue} waiting={waiting} canAsk={canAsk} onAsk={() => onAsk(p)} onPick={(f) => setForms({ ...forms, [p.key]: f })} />
              </div>
            </div>
            <div className="thumb">
              {sure.length > 1 && <button className="strip" onClick={() => onFileAll(sure)}>{sure.length} strong matches<b>Confirm all</b></button>}
              {more && (
                <div className="more">
                  <button disabled={p.sending} onClick={() => { afresh(); onRetake(p); }}><Icon name="scan" size={18} />Photograph again</button>
                  {canAsk && <button disabled={!!waiting} onClick={() => setSheet("again")}><Icon name="spark" size={18} />Re-estimate</button>}
                  <button disabled={p.sending || !(p.photos.front || p.photos.back)} onClick={() => setSheet("turn")}><Icon name="turn" size={18} />Rotate</button>
                  <button className="danger" disabled={p.sending} onClick={() => onDiscard(p)}><Icon name="trash" size={18} />Discard</button>
                </div>
              )}
              <div className="acts">
                <button className="sq" onClick={skip} disabled={list.length < 2}>Skip</button>
                <button className="sq" disabled={p.sending} onClick={() => setEdit(true)}>Fix</button>
                <button className="sq" onClick={() => setMore(!more)} aria-expanded={more}>More</button>
                <button className="act" onClick={confirm} disabled={!!waiting}><Icon name={ready || waiting ? "check" : "pen"} />{ready || waiting ? "Confirm" : "Fill in"}</button>
              </div>
            </div>
          </>
        ) : incoming ? <p className="nothing">Developing the photos.</p> : (
          <div className="nothing">
            <h2>{filed ? `${filed} ${filed === 1 ? "piece" : "pieces"} filed` : "Nothing to review"}</h2>
            <p>{filed ? "Every one is on the map." : "New scans wait here until you confirm them."}</p>
            <button className="act" onClick={onClose}>See the map</button>
            <button className="act ghost" onClick={onScan}><Icon name="scan" />Scan more</button>
          </div>
        )}
      </div>
      {sheet === "turn" && p && <Turner piece={{ ...p, kind: form.kind }} onClose={() => setSheet(null)} onSave={(photos) => { setSheet(null); setMore(false); onTurn(p, photos); }} />}
      {sheet === "again" && p && <Again p={p} hint={told} onClose={() => setSheet(null)} onAsk={(said) => { afresh(); onAgain(p, said); }} onRetake={(said) => { afresh(); onRetake(p, said); }} />}
      {edit && p && <PieceForm title={p.guess ? "Fix the record" : "Describe the piece"} action="Confirm" initial={form} people={people} onClose={() => setEdit(false)}
        onSave={(f) => { setEdit(false); setForms({ ...forms, [p.key]: f }); go("file", (from) => onFile(p, f, from)); }} />}
    </section>
  );
}
