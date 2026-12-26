import { useState } from "react";
import { FIGHTERS, FUSIONS, LEGENDARY, RECIPES, describe } from "../game/data.js";
import { Atk, Hp, Page, Thing } from "./bits.jsx";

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
        {!open ? <p>{book.length} of {FUSIONS.length} found. Tap a blank for a hint.</p> : <>
          <Thing id={open} name="" className={known ? "" : "shadow"} />
          <div>
            <h2>{known ? FIGHTERS[open].name : "Not found yet"} {known && <><Atk n={FIGHTERS[open].atk} /><Hp n={FIGHTERS[open].hp} /></>}</h2>
            {known && <p>{describe(open)}</p>}
            <div className="recipes">{recipes.slice(0, known ? 9 : 1).map((r) => <span key={r.key}><Thing id={r.a} />+{known ? <Thing id={r.b} /> : <b>?</b>}</span>)}</div>
          </div>
        </>}
      </div>
      {grid(FUSIONS.filter((id) => !LEGENDARY.includes(id)))}
      <h2 className="book-head">Legendary: smash two things you already smashed</h2>
      {grid(LEGENDARY)}
    </Page>
  );
}
