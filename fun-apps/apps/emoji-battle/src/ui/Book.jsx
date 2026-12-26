import { useState } from "react";
import { ARCHETYPES, ARCH_IDS, FIGHTERS, LINES, MIX_IDS, STICKERS, describe, partsOf } from "../game/data.js";
import { Arch, Atk, Hp, Level, Page, Sticker, Thing } from "./bits.jsx";

/** The sticker album: the twelve lines, then every mix. */
export default function Book({ book, onBack }) {
  const [open, setOpen] = useState(null);
  const has = (id) => FIGHTERS[id].tier === 1 || book.includes(id);
  const d = open && FIGHTERS[open];
  const known = open && has(open);
  const parts = !d || d.tier === 1 ? null : d.arch.length === 2 ? partsOf(open) : Array(2).fill(LINES[d.arch[0]][d.tier - 2]);
  const cell = (id) => <button type="button" key={id} className={`${has(id) ? "has" : ""} ${open === id ? "on" : ""}`} onClick={() => setOpen(id)} aria-label={has(id) ? FIGHTERS[id].name : "Not found yet"}><Sticker e={FIGHTERS[id].e} /></button>;
  return (
    <Page title="Sticker album" onBack={onBack} className="book">
      <div className="book-detail">
        {!open ? <p>{book.length} of {STICKERS.length} found. Two the same evolve along a line. Two different basics make a mix.</p> : <>
          <Sticker e={d.e} className={known ? "" : "shadow"} />
          <div>
            <h2>{known ? d.name : "Not found yet"} <Level n={d.tier} />{known && <><Atk n={d.atk} /><Hp n={d.hp} /></>}</h2>
            {known && <p>{describe(open)}</p>}
            {parts && <div className="recipes"><span><Thing id={parts[0]} className={has(parts[0]) ? "" : "shadow"} />+{known || d.arch.length === 1 ? <Thing id={parts[1]} className={has(parts[1]) ? "" : "shadow"} /> : <b>?</b>}</span></div>}
          </div>
        </>}
      </div>
      <section><h2 className="book-head">Evolve</h2><div className="lines">{ARCH_IDS.map((a) => <div key={a}><Arch id={a} /><div className="album">{LINES[a].map(cell)}</div></div>)}</div></section>
      <section><h2 className="book-head">Mixes <small>{MIX_IDS.filter(has).length}/{MIX_IDS.length}</small></h2><div className="album">{MIX_IDS.map(cell)}</div></section>
    </Page>
  );
}
