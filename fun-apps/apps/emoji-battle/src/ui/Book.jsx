import { useState } from "react";
import { FIGHTERS, FUSIONS, RECIPES, describe } from "../game/data.js";
import { Atk, Fams, Hp, Page, Thing } from "./bits.jsx";

/** The sticker album: every smash you have found, and a nudge towards the rest. */
export default function Book({ book, onBack }) {
  const [open, setOpen] = useState(null);
  const recipes = open ? RECIPES.filter((r) => r.out === open) : [];
  const known = open && book.includes(open);
  const grid = (ids) => (
    <div className="album">{ids.map((id) => {
      const has = book.includes(id);
      return <button type="button" key={id} className={`${has ? "has" : ""} ${open === id ? "on" : ""}`} onClick={() => setOpen(id)} aria-label={has ? FIGHTERS[id].name : "Not found yet"}><Thing id={id} name="" /></button>;
    })}</div>
  );
  return (
    <Page title="Sticker album" onBack={onBack} className="book">
      <div className="book-detail">
        {!open ? <p>{book.length} of {FUSIONS.length} found. Tap a blank for a hint. Each run starts from the six basics, but you keep what you learn here.</p> : <>
          <Thing id={open} name="" className={known ? "" : "shadow"} />
          <div>
            <h2>{known ? FIGHTERS[open].name : "Not found yet"} {known && <><Atk n={FIGHTERS[open].atk} /><Hp n={FIGHTERS[open].hp} /></>}</h2>
            {known && <p>{describe(open)}</p>}
            <p className="info-tags"><b>Tier {FIGHTERS[open].tier}</b>{known && <Fams ids={FIGHTERS[open].fams} />}</p>
            <div className="recipes">{recipes.map((r) => (r.a
              ? <span key={r.a + r.b}><Thing id={r.a} />+{known ? <Thing id={r.b} /> : <b>?</b>}</span>
              : <span key={r.fams.join()} className="by-fam">{r.tier < 4 ? <><Fams ids={[r.fams[0]]} />+{known ? <Fams ids={[r.fams[1]]} /> : <b>?</b>}</> : "Any two"} <small>{r.tier < 4 ? "both" : ""} tier {r.tier}</small></span>))}</div>
          </div>
        </>}
      </div>
      {[2, 3, 4, 5].map((tier) => {
        const ids = FUSIONS.filter((id) => FIGHTERS[id].tier === tier);
        return <section key={tier}><h2 className="book-head">Tier {tier} <small>{ids.filter((id) => book.includes(id)).length}/{ids.length}</small></h2>{grid(ids)}</section>;
      })}
    </Page>
  );
}
