/* One player's run: team, coins and shop. Pure functions; each returns a new
   run, or null when the move is not allowed. */
import { FIGHTERS, ITEMS, THINGS, MAX_LEVEL, react, tierAt } from "./data.js";
import { makeRng } from "./rng.js";

export const TEAM = 5;
export const FIGHTER_SLOTS = 4;
export const ITEM_SLOTS = 3;
export const COINS = 10;
export const FIGHTER_COST = 3;

export const costOf = (id) => (THINGS[id].kind === "item" ? ITEMS[id].cost : FIGHTER_COST);
export const statsAt = (id, lvl) => ({ atk: FIGHTERS[id].atk + 2 * (lvl - 1), hp: FIGHTERS[id].hp + 2 * (lvl - 1) });
export const sellValue = (u) => u.lvl;

const clone = (run) => ({ ...run, team: run.team.map((u) => u && { ...u }), shop: run.shop.map((o) => o && { ...o }), fx: [] });
const withRng = (run, fn) => { const rng = makeRng(run.rng); const out = fn(rng); run.rng = rng.state; return out; };

const ctx = (run, rng) => ({
  friends: (me) => run.team.filter((u) => u && u !== me),
  ahead(me) { for (let i = run.team.indexOf(me) - 1; i >= 0; i -= 1) if (run.team[i]) return run.team[i]; return null; },
  front: () => run.team.find(Boolean),
  some: (arr, k) => rng.some(arr, k),
  coin(n) { run.coins += n; run.fx.push({ t: "coin", n }); },
  buff(u, a, h) { u.atk += a; u.hp += h; run.fx.push({ t: "buff", uid: u.uid, a, h }); },
});
const trigger = (run, u, on) => {
  const ab = FIGHTERS[u.id].ab;
  if (ab?.on === on) withRng(run, (rng) => ab.f(ctx(run, rng), u, u.lvl));
};

const roll = (run) => withRng(run, (rng) => {
  const tier = tierAt(run.round);
  const pool = (set) => Object.values(set).filter((d) => d.tier > 0 && d.tier <= tier).map((d) => d.id);
  const fighters = pool(FIGHTERS);
  const items = pool(ITEMS);
  run.shop = Array.from({ length: FIGHTER_SLOTS + ITEM_SLOTS }, (_, i) => {
    const old = run.shop[i];
    if (old?.frozen) return old;
    return { id: rng.pick(i < FIGHTER_SLOTS ? fighters : items), frozen: false };
  });
});

export function newRun(seed, extra = {}) {
  return openShop({ seed, rng: seed, round: 0, coins: 0, nextUid: 1, team: Array(TEAM).fill(null), shop: [], made: [], fx: [], budget: COINS, ...extra });
}

export function openShop(prev) {
  const run = clone(prev);
  run.round += 1;
  run.coins = run.budget;
  roll(run);
  run.team.forEach((u) => u && trigger(run, u, "begin"));
  return run;
}

export function closeShop(prev) {
  const run = clone(prev);
  run.team.forEach((u) => u && trigger(run, u, "end"));
  return run;
}

export function reroll(prev) {
  if (prev.coins < 1) return null;
  const run = clone(prev);
  run.coins -= 1;
  roll(run);
  return run;
}

export function toggleFreeze(prev, i) {
  if (!prev.shop[i]) return null;
  const run = clone(prev);
  run.shop[i].frozen = !run.shop[i].frozen;
  return run;
}

export function sell(prev, slot) {
  if (!prev.team[slot]) return null;
  const run = clone(prev);
  const u = run.team[slot];
  run.coins += sellValue(u);
  trigger(run, u, "sell");
  run.team[slot] = null;
  return run;
}

/** What dropping `id` on fighter `u` would do. */
export function outcome(id, lvl, u) {
  if (!u) return FIGHTERS[id] ? { t: "place" } : null;
  if (id === u.id) return lvl < MAX_LEVEL && u.lvl < MAX_LEVEL ? { t: "level" } : null;
  const made = react(id, u.id);
  if (made) return { t: "fuse", id: made };
  if (!ITEMS[id]) return null;
  if (ITEMS[id].level && u.lvl >= MAX_LEVEL) return null;
  return { t: "feed" };
}

const extra = (u) => { const b = statsAt(u.id, u.lvl); return { atk: Math.max(0, u.atk - b.atk), hp: Math.max(0, u.hp - b.hp) }; };

// Smash `a` (a fighter or an item id) into the fighter standing in `slot`.
function smash(run, slot, a, res) {
  const u = run.team[slot];
  const other = a.uid ? a : null;
  const ex = [u, other].filter(Boolean).map(extra).reduce((p, q) => ({ atk: p.atk + q.atk, hp: p.hp + q.hp }), { atk: 0, hp: 0 });
  const fused = res.t === "fuse";
  const id = fused ? res.id : u.id;
  const lvl = fused ? Math.max(u.lvl, other?.lvl || 1) : Math.min(MAX_LEVEL, u.lvl + other.lvl);
  const b = statsAt(id, lvl);
  const next = { uid: u.uid, id, lvl, atk: b.atk + ex.atk, hp: b.hp + ex.hp, perk: u.perk || other?.perk || null };
  run.team[slot] = next;
  run.fx.push({ t: fused ? "fuse" : "level", uid: next.uid, id, slot, from: [u.id, a.id] });
  if (fused) {
    if (!run.made.includes(id)) run.made = [...run.made, id];
    run.team.forEach((f) => f && f !== next && trigger(run, f, "fused"));
  }
}

function makeRoom(run, slot) {
  if (!run.team[slot]) return true;
  let gap = -1;
  for (let d = 1; d < TEAM && gap < 0; d += 1) for (const i of [slot + d, slot - d]) if (gap < 0 && i >= 0 && i < TEAM && !run.team[i]) gap = i;
  if (gap < 0) return false;
  const step = gap > slot ? -1 : 1;
  for (let i = gap; i !== slot; i += step) run.team[i] = run.team[i + step];
  run.team[slot] = null;
  return true;
}

export function buy(prev, i, slot) {
  const offer = prev.shop[i];
  if (!offer || prev.coins < costOf(offer.id)) return null;
  const run = clone(prev);
  const target = run.team[slot];
  const res = outcome(offer.id, 1, target);
  run.coins -= costOf(offer.id);
  run.shop[i] = null;
  if (FIGHTERS[offer.id]) {
    const d = FIGHTERS[offer.id];
    const u = { uid: run.nextUid, id: d.id, lvl: 1, atk: d.atk, hp: d.hp, perk: null };
    run.nextUid += 1;
    if (res?.t === "fuse" || res?.t === "level") {
      smash(run, slot, u, res);
    } else {
      if (!makeRoom(run, slot)) return null;
      run.team[slot] = u;
      run.fx.push({ t: "place", uid: u.uid });
    }
    if (d.ab?.on === "buy") withRng(run, (rng) => d.ab.f(ctx(run, rng), run.team[slot], 1));
    return run;
  }
  if (!target || !res) return null;
  if (res.t === "fuse") { smash(run, slot, { id: offer.id }, res); return run; }
  const it = ITEMS[offer.id];
  const buff = (u, a, h) => { u.atk += a; u.hp += h; run.fx.push({ t: "buff", uid: u.uid, a, h }); };
  if (it.all) run.team.forEach((u) => u && buff(u, it.all[0], it.all[1]));
  else if (it.level) { target.lvl += 1; buff(target, 2, 2); run.fx.push({ t: "level", uid: target.uid, id: target.id, slot, from: [] }); }
  else if (it.perk) { target.perk = it.perk; run.fx.push({ t: "perk", uid: target.uid }); }
  else buff(target, it.atk, it.hp);
  trigger(run, target, "eat");
  return run;
}

export function move(prev, from, to) {
  if (from === to || !prev.team[from]) return null;
  const run = clone(prev);
  const a = run.team[from];
  const b = run.team[to];
  const res = b && outcome(a.id, a.lvl, b);
  if (res?.t === "fuse" || res?.t === "level") {
    run.team[from] = null;
    smash(run, to, a, res);
  } else {
    run.team[to] = a;
    run.team[from] = b;
  }
  return run;
}
