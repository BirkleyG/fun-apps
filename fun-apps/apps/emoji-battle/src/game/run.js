/* One player's run: team, coins and shop. Pure functions; each returns a new
   run, or null when the move is not allowed. */
import { DEFAULT_DECK, FIGHTERS, ITEMS, THINGS, MAX_LEVEL, bestTier, bonusFor, countPack, packLevel, react } from "./data.js";
import { makeRng } from "./rng.js";

export const TEAM = 5;
export const FIGHTER_SLOTS = 4;
export const ITEM_SLOTS = 3;
export const COINS = 10;
export const FIGHTER_COST = 3; // the same for everyone, whatever the tier
const MAX_SAVED = 4;
/* How often each tier turns up, by the best tier unlocked this run. */
const ODDS = [null, [1], [64, 36], [50, 32, 18], [42, 28, 18, 12]];

export const costOf = (id) => (THINGS[id].kind === "item" ? ITEMS[id].cost : FIGHTER_COST);
export const sellValue = (u) => Math.min(FIGHTER_COST, FIGHTERS[u.id].tier + u.lvl - 1);

const clone = (run) => ({ ...run, team: run.team.map((u) => u && { ...u }), shop: run.shop.map((o) => o && { ...o }), fx: [] });
const withRng = (run, fn) => { const rng = makeRng(run.rng); const out = fn(rng); run.rng = rng.state; return out; };

const ctx = (run) => ({
  save(n) { run.saved = Math.min(MAX_SAVED, run.saved + n); run.fx.push({ t: "coin", n }); },
  grow(u, n, cap) { const got = Math.min(n, cap - (u.grown || 0)); if (got > 0) { u.grown = (u.grown || 0) + got; this.buff(u, got, got); } },
  buff(u, a, h) { u.atk += a; u.hp += h; run.fx.push({ t: "buff", uid: u.uid, a, h }); },
});
const trigger = (run, u, on) => {
  FIGHTERS[u.id].abs.forEach((ab) => { if (ab.on === on) ab.f(ctx(run), u, packLevel(countPack(run.team)[ab.arch] || 0)); });
};

const roll = (run) => withRng(run, (rng) => {
  const best = bestTier(run.unlocked);
  const items = Object.keys(ITEMS).filter((id) => ITEMS[id].from <= best);
  // Pick a tier first, then anyone unlocked in it (or the nearest tier below).
  const fighter = () => {
    let n = rng.int(100);
    let tier = 1;
    if (best > 1) while (n >= ODDS[best][tier - 1] && tier < best) { n -= ODDS[best][tier - 1]; tier += 1; }
    let ids = [];
    for (; !ids.length; tier -= 1) ids = run.unlocked.filter((id) => FIGHTERS[id].tier === tier);
    return rng.pick(ids);
  };
  run.shop = Array.from({ length: FIGHTER_SLOTS + ITEM_SLOTS }, (_, i) => {
    const old = run.shop[i];
    if (old?.frozen) return old;
    return { id: i < FIGHTER_SLOTS ? fighter() : rng.pick(items), frozen: false };
  });
});

export function newRun(seed, extra = {}) {
  return openShop({ seed, rng: seed, round: 0, coins: 0, nextUid: 1, team: Array(TEAM).fill(null), shop: [], unlocked: DEFAULT_DECK, saved: 0, fx: [], budget: COINS, ...extra });
}

export function openShop(prev) {
  const run = clone(prev);
  run.round += 1;
  run.coins = run.budget + run.saved;
  run.saved = 0;
  roll(run);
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
  run.team[slot] = null;
  return run;
}

/** What dropping `id` on fighter `u` would do. */
export function outcome(id, lvl, u) {
  if (!u) return FIGHTERS[id] ? { t: "place" } : null;
  if (id === u.id) return lvl < MAX_LEVEL && u.lvl < MAX_LEVEL ? { t: "level" } : null;
  const made = react(id, u.id);
  if (made) return { t: "fuse", id: made };
  if (!ITEMS[id] || id === "fire") return null;
  return { t: "feed" };
}

/* Smash `a` (a fighter, or an item) into the fighter standing in `slot`.
   Nothing is ever lost: attack and health add up, plus a bonus for a new tier,
   and the better level and any held item carry over. */
function smash(run, slot, a, res) {
  const u = run.team[slot];
  const fused = res.t === "fuse";
  const id = fused ? res.id : u.id;
  const d = FIGHTERS[id];
  const extra = fused ? bonusFor(d.tier) : 0;
  const next = {
    uid: u.uid, id,
    lvl: fused ? Math.max(u.lvl, a.lvl || 1) : Math.min(MAX_LEVEL, u.lvl + a.lvl),
    atk: Math.max(d.atk, u.atk + a.atk + extra),
    hp: Math.max(d.hp, u.hp + a.hp + extra),
    perk: u.perk || a.perk || null,
    grown: Math.max(u.grown || 0, a.grown || 0),
  };
  run.team[slot] = next;
  const isNew = fused && !run.unlocked.includes(id);
  if (isNew) run.unlocked = [...run.unlocked, id];
  run.fx.push({ t: fused ? "fuse" : "level", uid: next.uid, id, isNew, from: [u.id, a.id] });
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
    return run;
  }
  if (!target || !res) return null;
  if (res.t === "fuse") { smash(run, slot, ITEMS[offer.id], res); return run; }
  const it = ITEMS[offer.id];
  const buff = (u, a, h) => { u.atk += a; u.hp += h; run.fx.push({ t: "buff", uid: u.uid, a, h }); };
  if (it.perk) { target.perk = it.perk; run.fx.push({ t: "perk", uid: target.uid }); }
  else buff(target, it.atk, it.hp);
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
