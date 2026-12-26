// Rules check: node scripts/check.mjs — plays thousands of random moves and fights looking for broken states.
import assert from "node:assert/strict";
import { ARCH_IDS, DEFAULT_DECK, FIGHTERS, RECIPES, STARTERS, STICKERS, THINGS, describe, react } from "../src/game/data.js";
import { fight } from "../src/game/battle.js";
import * as R from "../src/game/run.js";
import { opponent } from "../src/game/bot.js";
import { findOpponent, packTeam, readTeam } from "../src/game/past.js";
import { randomNames, readName } from "../src/game/names.js";
import { makeRng } from "../src/game/rng.js";

const ids = Object.keys(FIGHTERS).filter((id) => FIGHTERS[id].tier > 0);
const faces = new Map();
Object.values(THINGS).forEach((d) => { const key = d.base || d.id; assert([undefined, key].includes(faces.get(d.e)), `${d.e} is used twice`); faces.set(d.e, key); });
Object.keys(THINGS).forEach((id) => [1, 2, 3].forEach((l) => [{}, Object.fromEntries(ARCH_IDS.map((a) => [a, 9]))].forEach((p) => assert(!/undefined|NaN/.test(describe(id, l, p)), id))));
assert.equal(ARCH_IDS.length, 12); assert.equal(STARTERS.length, 12);
// Every same-tier pair smashes, one tier up, into something that belongs to both parents' main archetypes.
const reached = new Set();
const all = Object.keys(THINGS);
all.forEach((a) => all.forEach((b) => {
  const out = react(a, b);
  const [p, q] = [THINGS[a], THINGS[b]];
  if (a !== b && p.kind === "fighter" && q.kind === "fighter") assert.equal(Boolean(out), p.tier === q.tier && p.tier > 0 && p.tier < 4, `${a}+${b}`);
  if (!out) return;
  const r = FIGHTERS[out];
  reached.add(r.base);
  [p, q].filter((d) => d.kind === "fighter").forEach((d) => { assert.equal(r.tier, d.tier + 1); assert(r.arch.includes(d.main), `${out} forgets ${d.id}`); });
}));
assert.deepEqual([...reached].sort(), [...STICKERS].sort(), "something can never be made");
STICKERS.forEach((s) => assert.equal(RECIPES.filter((r) => r.out === s).length, 1, s));
Object.values(FIGHTERS).filter((d) => d.tier).forEach((d) => assert.equal(R.costOf(d.id), 3));
randomNames(24).forEach((n) => assert.deepEqual(readName(n.name), n));
["", "Soggy", "Soggy <b>", "toString Waffle", 7, null].forEach((n) => assert.equal(readName(n), null));

// Stored teams from other devices: good ones fight, bad ones are ignored, and no one is met twice.
const some = opponent(9, 5, "normal").team;
assert(readTeam(packTeam(some)));
[null, {}, [], [{ id: "nope", lvl: 1, atk: 1, hp: 1 }], [{ id: "bones", lvl: 1, atk: 1, hp: 1 }], [{ id: "bee", lvl: 9, atk: 1, hp: 1 }], [{ id: "bee", lvl: 1, atk: "9", hp: 1 }], [{ id: "bee", lvl: 1, atk: 1e9, hp: 1 }], Array(6).fill({ id: "bee", lvl: 1, atk: 1, hp: 1 })].forEach((t) => assert.equal(readTeam(t), null));
const entry = { key: "k", name: "Soggy Waffle", team: packTeam(some) };
const ask = (pool, met) => findOpponent({ seed: 9, round: 5, level: "normal", boss: false, pool, met });
assert.equal(ask([entry]).past, "player");
assert.equal(ask([entry], ["k"]).past, undefined);
assert.equal(ask([{ ...entry, own: true, key: "o" }, entry]).key, "k");
assert.equal(ask([{ ...entry, name: "Rude Word" }]).past, undefined);
assert.equal(ask([{ ...entry, team: [{ id: "bee", lvl: 1, atk: 1, hp: 1 }] }]).past, undefined);
assert.equal(R.newRun(1).round, 1);

const rng = makeRng(42);
const PERKS = [null, null, "shield", "skull"];
let mirror = 0;
for (let i = 0; i < 6000; i += 1) {
  const team = () => Array.from({ length: 5 }, () => { const id = rng.pick(ids); const lvl = 1 + rng.int(3); return rng.next() < 0.15 ? null : { id, lvl, atk: FIGHTERS[id].atk * lvl, hp: FIGHTERS[id].hp * lvl, perk: rng.pick(PERKS) }; });
  const [a, b] = [team(), team()];
  const before = JSON.stringify([a, b]);
  const f = fight(a, b, i);
  assert.deepEqual(f, fight(a, b, i)); assert.equal(JSON.stringify([a, b]), before);
  assert(f.events.length < 1500, `long fight ${f.events.length}`);
  // Replay the script the way the screen does and make sure it agrees with the result.
  const units = new Map(); const line = [[], []];
  f.opening.forEach((l, s) => l.forEach((u) => { units.set(u.uid, { ...u }); line[s].push(u.uid); }));
  f.events.forEach((e) => {
    if (e.t === "summon") { assert(!units.has(e.u.uid)); units.set(e.u.uid, { ...e.u }); line[e.u.side].splice(e.at, 0, e.u.uid); return; }
    if (e.t === "clash") { assert.equal(line[0][0], e.a); assert.equal(line[1][0], e.b); return; }
    const u = units.get(e.u); assert(u, "event for a missing fighter");
    if (e.t === "ko") line[u.side] = line[u.side].filter((x) => x !== e.u);
    if (e.t === "dmg" || e.t === "heal") u.hp = e.hp;
    if (e.t !== "cast" && e.t !== "ko") assert(line[u.side].includes(e.u) , `${e.t} on fallen`);
    Object.entries(e).forEach(([k, v]) => assert(!Number.isNaN(v), k));
  });
  assert.deepEqual(line.map((l) => l.length), f.left);
  mirror += f.winner === 0 ? 1 : f.winner === 1 ? -1 : 0;
}
assert(Math.abs(mirror) < 300, `one side is favoured: ${mirror}`);

for (let i = 0; i < 1500; i += 1) {
  let run = R.newRun(i, { unlocked: i % 2 ? rng.some(STARTERS, 6) : DEFAULT_DECK });
  for (let k = 0; k < 90; k += 1) {
    const snap = JSON.stringify(run);
    const next = [() => R.buy(run, rng.int(7), rng.int(5)), () => R.buy(run, rng.int(7), rng.int(5)), () => R.move(run, rng.int(5), rng.int(5)), () => R.reroll(run), () => (rng.next() < 0.2 ? R.sell(run, rng.int(5)) : null), () => R.toggleFreeze(run, rng.int(7)), () => (rng.next() < 0.4 ? R.openShop(R.closeShop(run)) : null)][rng.int(7)]();
    assert.equal(JSON.stringify(run), snap, "a move changed the previous state");
    const smashed = next?.fx.find((f) => f.t === "fuse" || f.t === "level");
    if (smashed) {
      const u = next.team.find((f) => f?.uid === smashed.uid);
      const was = run.team.find((f) => f?.uid === smashed.uid);
      assert(u.atk >= was.atk && u.hp >= was.hp && u.atk + u.hp > was.atk + was.hp && u.lvl >= was.lvl, "a smash made something worse");
      if (smashed.t === "fuse") assert(next.unlocked.includes(u.id));
    }
    if (next) run = next;
    assert(run.shop.every((o) => !o || !FIGHTERS[o.id] || run.unlocked.includes(o.id)), "shop sold something locked");
    assert(run.coins >= 0 && run.saved <= 4); run.team.forEach((u) => u && assert((u.grown || 0) <= 10)); assert.equal(run.team.length, 5); assert.equal(run.shop.length, 7);
    run.team.forEach((u) => u && assert(u.atk > 0 && u.hp > 0 && u.lvl >= 1 && u.lvl <= 3 && FIGHTERS[u.id]));
    const seen = run.team.filter(Boolean).map((u) => u.uid); assert.equal(new Set(seen).size, seen.length);
  }
}
assert.deepEqual(opponent(5, 6, "normal"), opponent(5, 6, "normal"));
console.log(`ok: ${STICKERS.length} stickers, side bias ${mirror}/6000`);
