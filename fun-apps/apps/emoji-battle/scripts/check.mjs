// Rules check: node scripts/check.mjs — plays thousands of random moves and fights looking for broken states.
import assert from "node:assert/strict";
import { FIGHTERS, FUSIONS, ITEMS, RECIPES, THINGS, describe } from "../src/game/data.js";
import { fight } from "../src/game/battle.js";
import * as R from "../src/game/run.js";
import { opponent } from "../src/game/bot.js";
import { makeRng } from "../src/game/rng.js";

const keys = new Set();
RECIPES.forEach((r) => { assert(THINGS[r.a] && THINGS[r.b] && FIGHTERS[r.out], r.key); assert(!keys.has(r.key), `duplicate ${r.key}`); keys.add(r.key); assert(!(ITEMS[r.a] && ITEMS[r.b])); assert.equal(FIGHTERS[r.out].tier, 0); });
Object.keys(THINGS).forEach((id) => [1, 2, 3].forEach((l) => assert(!/undefined|NaN/.test(describe(id, l)), id)));
assert.equal(R.newRun(1).round, 1);

const rng = makeRng(42);
const ids = Object.keys(FIGHTERS);
const PERKS = [null, null, "bolt", "moon", "shield", "skull"];
let mirror = 0;
for (let i = 0; i < 6000; i += 1) {
  const team = () => Array.from({ length: 5 }, () => { const id = rng.pick(ids); const lvl = 1 + rng.int(3); return rng.next() < 0.15 ? null : { id, lvl, ...R.statsAt(id, lvl), perk: rng.pick(PERKS) }; });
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
    if (e.t !== "cast" && e.t !== "ko") assert(line[u.side].includes(e.u) , `${e.t} on fallen`);
    Object.entries(e).forEach(([k, v]) => assert(!Number.isNaN(v), k));
  });
  assert.deepEqual(line.map((l) => l.length), f.left);
  mirror += f.winner === 0 ? 1 : f.winner === 1 ? -1 : 0;
}
assert(Math.abs(mirror) < 300, `one side is favoured: ${mirror}`);

for (let i = 0; i < 1500; i += 1) {
  let run = R.newRun(i);
  for (let k = 0; k < 90; k += 1) {
    const snap = JSON.stringify(run);
    const next = [() => R.buy(run, rng.int(7), rng.int(5)), () => R.buy(run, rng.int(7), rng.int(5)), () => R.move(run, rng.int(5), rng.int(5)), () => R.reroll(run), () => (rng.next() < 0.2 ? R.sell(run, rng.int(5)) : null), () => R.toggleFreeze(run, rng.int(7)), () => (rng.next() < 0.4 ? R.openShop(R.closeShop(run)) : null)][rng.int(7)]();
    assert.equal(JSON.stringify(run), snap, "a move changed the previous state");
    if (next) run = next;
    assert(run.coins >= 0); assert.equal(run.team.length, 5); assert.equal(run.shop.length, 7);
    run.team.forEach((u) => u && assert(u.atk > 0 && u.hp > 0 && u.lvl >= 1 && u.lvl <= 3 && FIGHTERS[u.id]));
    const seen = run.team.filter(Boolean).map((u) => u.uid); assert.equal(new Set(seen).size, seen.length);
  }
}
assert.deepEqual(opponent(5, 6, "normal"), opponent(5, 6, "normal"));
console.log(`ok: ${RECIPES.length} recipes, ${FUSIONS.length} fusions, side bias ${mirror}/6000`);
