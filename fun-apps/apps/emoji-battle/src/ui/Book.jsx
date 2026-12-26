import { useState } from "react";
import { RECIPES, STICKERS, describe, sampleOf } from "../game/data.js";
import { Arch, Atk, Hp, Page, Points, Sticker, Thing } from "./bits.jsx";

const nameOf = (base) => sampleOf(base).plain || sampleOf(base).name;

/** The sticker album: every smash you have found, and a nudge towards the rest. */
export default function Book({ book, onBack }) {
  const [open, setOpen] = useState(null);
  const recipe = open && RECIPES.find((r) => r.out === open);
  const d = open && sampleOf(open);
  const known = open && book.includes(open);
  const grid = (ids) => (
    <div className="album">{ids.map((id) => {
      const has = book.includes(id);
      return <button type="button" key={id} className={`${has ? "has" : ""} ${open === id ? "on" : ""}`} onClick={() => setOpen(id)} aria-label={has ? nameOf(id) : "Not found yet"}><Sticker e={sampleOf(id).e} /></button>;
    })}</div>
  );
  return (
    <Page title="Sticker album" onBack={onBack} className="book">
      <div className="book-detail">
        {!open ? <p>{book.length} of {STICKERS.length} found. Tap a blank for a hint. Unlocks reset every run, but you keep what you learn here.</p> : <>
          <Sticker e={d.e} className={known ? "" : "shadow"} />
          <div>
            <h2>{known ? nameOf(open) : "Not found yet"} {known && d.tier === 2 && <><Atk n={d.atk} /><Hp n={d.hp} /></>}</h2>
            <p className="info-tags"><b>Tier {d.tier}</b>{known && (d.tier === 2 ? <Points of={d.points} /> : <Arch id={d.main} />)}</p>
            {known && <p>{d.tier === 2 ? describe(open) : `${d.abs[0].t(1)} Its second archetype comes from whatever you drop on it.`}</p>}
            {recipe.a
              ? <div className="recipes"><span><Thing id={recipe.a} />+{known ? <Thing id={recipe.b} /> : <b>?</b>}</span></div>
              : <p>Drop any tier {recipe.tier} on a tier {recipe.tier} <Arch id={recipe.arch} />{d.tier === 3 && ". What you drop decides which of two you get"}.</p>}
          </div>
        </>}
      </div>
      {[2, 3, 4].map((tier) => {
        const ids = STICKERS.filter((id) => sampleOf(id).tier === tier);
        return <section key={tier}><h2 className="book-head">Tier {tier} <small>{ids.filter((id) => book.includes(id)).length}/{ids.length}</small></h2>{grid(ids)}</section>;
      })}
    </Page>
  );
}
