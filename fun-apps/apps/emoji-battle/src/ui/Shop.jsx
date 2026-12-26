import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ARCHETYPES, FIGHTERS, ITEMS, LINES, PACK, THINGS, TREATS, bestTier, countPack, describe, packLevel } from "../game/data.js";
import * as R from "../game/run.js";
import { play } from "../lib/audio.js";
import { Atk, Button, Arch, Coin, Hp, Ladder, Level, PERKS, Sticker, Thing, goalOf } from "./bits.jsx";
import Scene, { placeFor } from "./Scene.jsx";

const spotX = (slot) => 10 + (R.TEAM - 1 - slot) * 20; // front of the line stands on the right

function hintFor(id, target, book) {
  const res = target && R.outcome(id, target);
  if (!res) return null;
  if (res.t === "fuse") return book.includes(res.id) ? { cls: "fuse", label: <>= <Thing id={res.id} /></> } : { cls: "fuse secret", label: "???" };
  if (res.t === "feed") return { cls: "feed", label: "feed" };
  return null;
}

/** What a smash changed: before and after, side by side. */
function Gains({ info }) {
  const d = FIGHTERS[info.id];
  const evolved = d.arch.length === 1;
  const old = evolved && Math.max(...info.from.map((id) => FIGHTERS[id]?.abs.find((a) => a.arch === d.arch[0])?.n(0) || 0));
  return (
    <span className="gains">
      <span><Atk n={info.was[0]} /><i>➜</i><Atk n={info.now[0]} /></span>
      <span><Hp n={info.was[1]} /><i>➜</i><Hp n={info.now[1]} /></span>
      {evolved ? <span><Arch id={d.arch[0]} /> <b>{old}</b><i>➜</i><b>{d.abs[0].n(0)}</b></span> : <span>{d.arch.map((a, k) => <span key={a}>{k > 0 && " + "}<Arch id={a} /></span>)}</span>}
    </span>
  );
}

function Reveal({ info, onClose }) {
  const d = FIGHTERS[info.id];
  return (
    <button type="button" className={`reveal tier-${d.tier}`} onClick={onClose} autoFocus>
      <span className="rays" />
      <span className="reveal-sum"><Thing id={info.from[1]} /><i>+</i><Thing id={info.from[0]} /></span>
      <Thing id={info.id} className="reveal-big" />
      <span className="reveal-new">{d.arch.length === 1 ? "Evolved!" : "New mix!"}</span>
      <span className="reveal-name">{d.name} <Level n={d.tier} /></span>
      <Gains info={info} />
      <span className="reveal-text">{describe(info.id)}</span>
      <span className="reveal-pool">{info.gifts.length > 0 && info.gifts.map((g) => <Thing key={g} id={g} />)}{info.gifts.length ? ` and ${d.name} can now turn up in your shop.` : `${d.name} can now turn up in your shop this run.`}</span>
      <span className="reveal-go">Tap to keep going</span>
    </button>
  );
}

function Treats({ choices, onPick }) {
  return (
    <div className="treats">
      <h1>Pick a treat</h1>
      <p>It lasts the whole run.</p>
      {choices.map((id) => <button type="button" key={id} onClick={() => onPick(id)}><Sticker e={TREATS[id].e} /><span><b>{TREATS[id].name}</b>{TREATS[id].text}</span></button>)}
    </div>
  );
}

export default function Shop({ run, onRun, onFight, hud, book, onDiscover, onQuit, coach, fightLabel = "Fight!" }) {
  const [sel, setSel] = useState(null); // { from: "shop" | "team", i }
  const [drag, setDrag] = useState(null);
  const [floats, setFloats] = useState([]);
  const [reveal, setReveal] = useState(null);
  const [warn, setWarn] = useState(null); // a short message; `good` ones are news, not trouble
  const [tip, setTip] = useState(null); // archetype being explained
  const [up, setUp] = useState(null); // the smash that just happened
  const [boom, setBoom] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const ghost = useRef(null);
  const press = useRef(null);
  const live = useRef({});
  const fid = useRef(0);

  const held = drag || sel;
  const holding = held && (held.from === "shop" ? run.shop[held.i] : run.team[held.i]);
  const full = run.team.every(Boolean);
  const count = run.team.filter(Boolean).length;

  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.current.push(t); };
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const complain = (text) => { play("no"); const k = Math.random(); setWarn({ text, k }); later(() => setWarn((w) => (w?.k === k ? null : w)), 1900); };

  const explain = (t) => { play("tap"); const k = Math.random(); setWarn({ k, good: true, text: `${t.name}: ${t.text}` }); later(() => setWarn((w) => (w?.k === k ? null : w)), 3500); };

  const showFx = (next) => {
    const add = [];
    next.fx.forEach((f) => {
      if (f.t === "buff") add.push({ k: (fid.current += 1), uid: f.uid, a: f.a, h: f.h });
      if (f.t === "coin") play("coin");
      if (f.t === "place") play("drop");
      if (f.t === "perk") play("up");
      if (f.t === "fuse") {
        play("fuse");
        setBoom({ uid: f.uid, k: Math.random(), kind: "fuse" });
        const tier = FIGHTERS[f.id].tier;
        const gifts = tier > bestTier(run.unlocked) ? Object.keys(ITEMS).filter((id) => ITEMS[id].from === tier) : [];
        if (!book.includes(f.id)) { onDiscover(f.id); later(() => setReveal({ ...f, gifts }), 420); }
        setUp(f);
        later(() => setUp((u) => (u === f ? null : u)), 5000);
      }
    });
    if (add.length) {
      if (!next.fx.some((f) => f.t !== "buff")) play("pop");
      setFloats((fl) => [...fl, ...add]);
      const ids = new Set(add.map((a) => a.k));
      later(() => setFloats((fl) => fl.filter((f) => !ids.has(f.k))), 1100);
    }
  };
  const commit = (next, keep) => { onRun(next); showFx(next); if (!keep) setSel(null); return true; };

  const drop = (src, slot) => {
    if (leaving) return false;
    if (src.from === "team") { const n = R.move(run, src.i, slot); return n ? commit(n) : false; }
    const offer = run.shop[src.i];
    if (!offer) return false;
    if (run.coins < R.costOf(offer.id, run)) { complain("Not enough coins."); return false; }
    const n = R.buy(run, src.i, slot);
    if (n) return commit(n);
    const target = run.team[slot];
    if (ITEMS[offer.id]) complain(target ? offer.id === "fire" ? "Fire only works on basic fighters." : "That can't go there." : "Drop items on a fighter.");
    else complain("Your team is full. Sell someone to make room.");
    return false;
  };
  const act = (src) => {
    if (leaving || !src) return;
    if (src.from === "shop") { const n = R.toggleFreeze(run, src.i); if (n) { play("tap"); onRun(n); } } else {
      const n = R.sell(run, src.i);
      if (n) { play("coin"); commit(n); }
    }
  };
  live.current = { drop, act };
  useEffect(() => { if (sel) { setTip(null); setUp(null); } }, [sel]);

  /* One set of pointer handlers covers mouse and touch: a short press selects,
     a press that travels becomes a drag. */
  const onDown = useCallback((ev, src, e) => {
    if (ev.button) return;
    press.current = { src, e, x: ev.clientX, y: ev.clientY, moved: false };
  }, []);
  useEffect(() => {
    const place = (ev) => { if (ghost.current) ghost.current.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px)`; };
    const mv = (ev) => {
      const p = press.current;
      if (!p) return;
      if (!p.moved && Math.hypot(ev.clientX - p.x, ev.clientY - p.y) > 7) { p.moved = true; play("peel"); setSel(null); setDrag({ ...p.src, e: p.e, x: ev.clientX, y: ev.clientY }); }
      if (p.moved) place(ev);
    };
    const up = (ev) => {
      const p = press.current;
      press.current = null;
      if (!p?.moved) return;
      setDrag(null);
      swallow.current = true;
      setTimeout(() => { swallow.current = false; }, 0);
      if (ev.type === "pointercancel") return;
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const slot = el?.closest("[data-slot]");
      if (slot) live.current.drop(p.src, Number(slot.dataset.slot));
      else if (el?.closest("[data-act]")) live.current.act(p.src);
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
  }, []);
  const swallow = useRef(false);

  const tapShop = (i) => { if (swallow.current || !run.shop[i]) return; play("tap"); setSel(sel?.from === "shop" && sel.i === i ? null : { from: "shop", i }); };
  const tapSlot = (slot) => {
    if (swallow.current) return;
    const u = run.team[slot];
    if (sel?.from === "shop") {
      const offer = run.shop[sel.i];
      if (!u || !full || R.outcome(offer.id, u) || ITEMS[offer.id]) { drop(sel, slot); return; }
    }
    if (sel?.from === "team" && !u) { drop(sel, slot); return; }
    if (u) { play("tap"); setSel(sel?.from === "team" && sel.i === slot ? null : { from: "team", i: slot }); }
  };

  const spark = useMemo(() => run.shop.map((o) => Boolean(o && run.team.some((u) => u && R.outcome(o.id, u)?.t === "fuse"))), [run]);

  const fight = () => {
    if (leaving) return;
    if (!count) { complain("You need at least one fighter."); return; }
    setLeaving(true); setSel(null);
    const next = R.closeShop(run);
    onRun(next);
    showFx(next);
    later(() => onFight(next), next.fx.length ? 1000 : 150);
  };

  const unit = held?.from === "team" ? run.team[held.i] : null;
  const info = holding && THINGS[holding.id];
  const pack = countPack(run.team);
  const packs = Object.entries(pack).sort((a, b) => b[1] - a[1]).slice(0, 6);

  return (
    <div className={`shop ${drag ? "is-dragging" : ""}`}>
      <section className="field">
        <Scene place={placeFor(run.round)} />
        <div className="hud">
          <Button className="btn-round" onClick={onQuit} aria-label="Leave">✕</Button>
          {hud}
          <span className={`purse ${warn?.text.startsWith("Not enough") ? "shake" : ""}`} key={warn?.k}><Coin /><b>{run.coins}</b></span>
        </div>
        <div className="packs">{run.treats.map((t) => <button type="button" key={t} className="treat" aria-label={TREATS[t].name} onClick={() => explain(TREATS[t])}><Sticker e={TREATS[t].e} /></button>)}{packs.map(([a, n]) => (
          <button type="button" key={a} className={`arch arch-${a} ${packLevel(n) ? "" : "off"}`} onClick={() => { play("tap"); setSel(null); setTip(tip === a ? null : a); }}>
            {ARCHETYPES[a].name} {n}/{goalOf(n)}{packLevel(n) > 0 && <i>{"•".repeat(packLevel(n))}</i>}
          </button>))}</div>
        <div className="line">
          <span className="front-tag">front</span>
          {run.team.map((u, slot) => {
            const same = held?.from === "team" && held.i === slot;
            const hint = holding && !same ? hintFor(holding.id, u, book) : null;
            return (
              <button type="button" key={`s${slot}`} data-slot={slot} className={`spot ${holding && !u && FIGHTERS[holding.id] ? "open" : ""} ${hint ? `can ${hint.cls}` : ""}`} style={{ left: `${spotX(slot)}%` }} onClick={() => tapSlot(slot)}
                onPointerDown={(ev) => u && onDown(ev, { from: "team", i: slot }, FIGHTERS[u.id].e)} aria-label={u ? `${FIGHTERS[u.id].name}, ${u.atk} attack, ${u.hp} health` : `Empty spot ${slot + 1}`}>
                {hint && <span className="hint">{hint.label}</span>}
              </button>
            );
          })}
          {run.team.map((u, slot) => u && (
            <div key={u.uid} className={`unit form-${FIGHTERS[u.id].tier} ${sel?.from === "team" && sel.i === slot ? "sel" : ""} ${drag?.from === "team" && drag.i === slot ? "gone" : ""}`} style={{ left: `${spotX(slot)}%`, "--d": `${slot * -0.37}s` }}>
              <span className={`shade tier-${FIGHTERS[u.id].tier}`} />
              <span className="bob" key={boom?.uid === u.uid ? boom.k : "still"} data-boom={boom?.uid === u.uid ? boom.kind : undefined}><Thing id={u.id} className="flip" /></span>
              <Level n={FIGHTERS[u.id].tier} />
              {u.perk && <Sticker e={PERKS[u.perk]} className="perk" />}
              <span className="stats"><Atk n={u.atk} /><Hp n={u.hp} /></span>
              {boom?.uid === u.uid && <span className="burst" key={`b${boom.k}`} />}
              {floats.filter((f) => f.uid === u.uid).map((f, i) => <span className="float" key={f.k} style={{ "--i": i }}>+{f.a}/+{f.h}</span>)}
            </div>
          ))}
        </div>
      </section>

      <section className="sheet">
        <div className={`info ${warn ? (warn.good ? "good" : "warn") : ""}`} aria-live="polite">
          {warn ? <p className="info-text">{warn.text}</p> : info ? (
            <>
              <Thing id={info.id} />
              <div className="info-body">
                <h2>{info.name}<Level n={info.tier || 1} />{info.arch?.length === 1 && <Arch id={info.arch[0]} />}</h2>
                                <p>{describe(info.id, unit || info.kind === "item" ? pack : countPack([...run.team, holding]))}{unit?.perk && ` ${ITEMS[unit.perk].text}`}</p>
                {info.kind === "fighter" && <div className="ways">{info.arch.map((a) => <span key={a}>{info.arch.length === 1 ? <Ladder arch={a} at={info.id} book={book} /> : <><Arch id={a} /><i>›</i><Sticker e={FIGHTERS[LINES[a][2]].e} name={ARCHETYPES[a].name} className={book.includes(LINES[a][2]) ? "" : "shadow"} /></>}</span>)}</div>}
              </div>
              {unit && !drag && <div className="nudge">
                <Button className="btn-round" disabled={held.i === R.TEAM - 1} onClick={() => { const n = R.move(run, held.i, held.i + 1); if (n) { commit(n, true); setSel(n.team[held.i + 1] ? { from: "team", i: held.i + 1 } : null); } }} aria-label="Move back">‹</Button>
                <Button className="btn-round" disabled={held.i === 0} onClick={() => { const n = R.move(run, held.i, held.i - 1); if (n) { commit(n, true); setSel({ from: "team", i: held.i - 1 }); } }} aria-label="Move forward">›</Button>
              </div>}
            </>
          ) : up ? <div className="upgrade"><Thing id={up.id} /><div><h2>{FIGHTERS[up.id].name}<Level n={FIGHTERS[up.id].tier} /></h2><Gains info={up} /></div></div> : tip ? <div className="info-body">
              <h2>{ARCHETYPES[tip].name}<small>{pack[tip] || 0} on your team</small></h2>
              <p>{PACK.map((need, i) => <span key={need} className={packLevel(pack[tip] || 0) > i ? "got" : ""}>{need}: +{ARCHETYPES[tip].boost[i]}{i < 2 ? ", " : ". "}</span>)}Added to the number on each {ARCHETYPES[tip].name}. Goes well with <Arch id={ARCHETYPES[tip].pal} /></p>
            </div> : coach ? <p className="info-text">{coach}</p> : <div className="pool"><p>Same + same evolves. Two different basics mix.</p><div>{[...run.unlocked].reverse().slice(0, 10).map((id) => <Thing key={id} id={id} />)}</div></div>}
        </div>

        <div className="offers">
          {run.shop.map((o, i) => {
            const d = o && THINGS[o.id];
            const cost = o && R.costOf(o.id, run);
            return (
              <button type="button" key={i} className={`offer ${i >= R.FIGHTER_SLOTS ? "item" : ""} ${o && d.tier ? `tier-${d.tier}` : ""} ${o ? "" : "empty"} ${o?.frozen ? "frozen" : ""} ${sel?.from === "shop" && sel.i === i ? "sel" : ""} ${drag?.from === "shop" && drag.i === i ? "gone" : ""} ${o && cost > run.coins ? "poor" : ""}`}
                disabled={!o} onClick={() => tapShop(i)} onPointerDown={(ev) => o && onDown(ev, { from: "shop", i }, d.e)} aria-label={o ? `${d.name}, ${cost} coins${o.frozen ? ", frozen" : ""}` : "Sold"}>
                {o && <>
                  <Thing id={o.id} key={o.id + run.rng} />
                  {spark[i] && <span className="spark" aria-label="Can be smashed"><svg viewBox="0 0 24 24"><path d="M12 0l3 9 9 3-9 3-3 9-3-9-9-3 9-3Z" /></svg></span>}
                  {d.kind === "fighter" ? <span className="stats"><Atk n={d.atk} /><Hp n={d.hp} /></span> : <span className="item-name">{d.name}</span>}
                  <span className="price"><Coin />{cost}</span>
                </>}
              </button>
            );
          })}
        </div>

        <div className="actions">
          <Button sound="roll" disabled={run.coins < R.rerollCost(run) || leaving} onClick={() => { const n = R.reroll(run); if (n) { setSel(null); onRun(n); } }}>Reroll <span className="cost"><Coin />{R.rerollCost(run)}</span></Button>
          <button type="button" data-act="1" className={`btn btn-white act ${drag ? "ready" : ""}`} disabled={!held} onClick={() => act(sel)}>
            {held?.from === "team" && unit ? <>Sell <span className="cost"><Coin />{R.sellValue(unit)}</span></> : held?.from === "shop" && run.shop[held.i]?.frozen ? "Unfreeze" : held ? "Freeze" : "Freeze or sell"}
          </button>
          <Button tone="go" className="fight" onClick={fight} disabled={leaving}>{fightLabel}</Button>
        </div>
      </section>

      {drag && <div className="ghost" ref={ghost} style={{ transform: `translate(${drag.x}px, ${drag.y}px)` }}><Sticker e={drag.e} className={drag.from === "team" ? "flip" : ""} /></div>}
      {run.choices && !reveal && <Treats choices={run.choices} onPick={(id) => { const n = R.pickTreat(run, id); if (n) { play("up"); onRun(n); } }} />}
      {reveal && <Reveal info={reveal} onClose={() => { play("tap"); setReveal(null); }} />}
    </div>
  );
}
