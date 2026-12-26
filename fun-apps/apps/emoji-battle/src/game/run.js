/* One player's run: team, coins and shop. Pure functions; each returns a new
   run, or null when the move is not allowed. */
import { DEFAULT_DECK, FIGHTERS, ITEMS, SMASH_BONUS, THINGS, TREATS, TREAT_ROUNDS, bestTier, countPack, packLevel, react } from "./data.js";
import { makeRng } from "./rng.js";

export const TEAM = 5;
export const FIGHTER_SLOTS = 4;
export const ITEM_SLOTS = 3;
export const COINS = 10;
export const FIGHTER_COST = 3; // the same for everyone, whatever the tier
const MAX_SAVED = 4;
/* How often each tier turns up, by the best tier unlocked this run. */
const ODDS = [null, [1], [78, 22], [67, 25, 8], [62, 25, 10, 3]];

const has = (run, treat) => run.treats.includes(treat);
export const costOf = (id, run) => (THINGS[id].kind === "item" ? Math.max(1, ITEMS[id].cost - (has(run, "coupon") ? 1 : 0)) : FIGHTER_COST);
export const rerollCost = (run) => (has(run, "magnet") && run.rolled < 2 ? 0 : 1);
export const sellValue = (u) => Math.min(FIGHTER_COST, FIGHTERS[u.id].tier);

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
  if (has(run, "match")) lightFire(run);
});

export function newRun(seed, extra = {}) {
  return openShop({ seed, rng: seed, round: 0, coins: 0, nextUid: 1, team: Array(TEAM).fill(null), shop: [], unlocked: DEFAULT_DECK, saved: 0, rolled: 0, treats: [], choices: null, fx: [], budget: COINS, ...extra });
}

export function openShop(prev) {
  const run = clone(prev);
  run.round += 1;
  run.coins = run.budget + run.saved + (has(run, "purse") ? 1 : 0);
  run.saved = 0;
  run.rolled = 0;
  if (TREAT_ROUNDS.includes(run.round)) run.choices = withRng(run, (rng) => rng.some(Object.keys(TREATS).filter((t) => !has(run, t)), 3));
  roll(run);
  return run;
}

/** Take one of the treats on offer. */
export function pickTreat(prev, id) {
  if (!prev.choices?.includes(id)) return null;
  const run = clone(prev);
  run.choices = null;
  run.treats = [...run.treats, id];
  if (id === "purse") run.coins += 1;
  if (id === "match") lightFire(run);
  return run;
}
function lightFire(run) {
  if (run.shop.some((o) => o?.id === "fire")) return;
  const i = run.shop.findLastIndex((o, k) => k >= FIGHTER_SLOTS && !o?.frozen);
  if (i >= 0) run.shop[i] = { id: "fire", frozen: false };
}

export function closeShop(prev) {
  const run = clone(prev);
  const front = run.team.find(Boolean);
  if (front && has(run, "medal")) ctx(run).buff(front, 2, 3);
  if (has(run, "photo") && run.team.every(Boolean)) run.team.forEach((u) => ctx(run).buff(u, 1, 1));
  run.team.forEach((u) => u && trigger(run, u, "end"));
  return run;
}

export function reroll(prev) {
  const cost = rerollCost(prev);
  if (prev.coins < cost) return null;
  const run = clone(prev);
  run.coins -= cost;
  run.rolled += 1;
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
export function outcome(id, u) {
  if (!u) return FIGHTERS[id] ? { t: "place" } : null;
  const made = react(id, u.id);
  if (made) return { t: "fuse", id: made };
  return ITEMS[id] && id !== "fire" ? { t: "feed" } : null;
}

/* Smash `a` (a fighter, or an item) into the fighter standing in `slot`.
   Nothing is ever lost: attack and health add up, plus a bonus, and any held item carries over. */
function smash(run, slot, a, id) {
  const u = run.team[slot];
  const d = FIGHTERS[id];
  const extra = SMASH_BONUS + (has(run, "hammer") ? 2 : 0);
  const next = {
    uid: u.uid, id,
    atk: Math.max(d.atk, u.atk + a.atk) + extra,
    hp: Math.max(d.hp, u.hp + a.hp) + extra,
    perk: u.perk || a.perk || null,
    grown: Math.max(u.grown || 0, a.grown || 0),
  };
  run.team[slot] = next;
  const isNew = !run.unlocked.includes(id);
  if (isNew) run.unlocked = [...run.unlocked, id];
  run.fx.push({ t: "fuse", uid: next.uid, id, isNew, from: [u.id, a.id], was: [Math.max(u.atk, a.atk), Math.max(u.hp, a.hp)], now: [next.atk, next.hp] });
  if (has(run, "balloon")) run.team.forEach((f) => f && f !== next && ctx(run).buff(f, 1, 1));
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
  if (!offer || prev.coins < costOf(offer.id, prev)) return null;
  const run = clone(prev);
  const target = run.team[slot];
  const res = outcome(offer.id, target);
  run.coins -= costOf(offer.id, prev);
  run.shop[i] = null;
  if (FIGHTERS[offer.id]) {
    const d = FIGHTERS[offer.id];
    const plus = has(run, "gym") ? 1 : 0;
    const u = { uid: run.nextUid, id: d.id, atk: d.atk + plus, hp: d.hp + plus, perk: null };
    run.nextUid += 1;
    if (res?.t === "fuse") {
      smash(run, slot, u, res.id);
    } else {
      if (!makeRoom(run, slot)) return null;
      run.team[slot] = u;
      run.fx.push({ t: "place", uid: u.uid });
    }
    return run;
  }
  if (!target || !res) return null;
  if (res.t === "fuse") { smash(run, slot, ITEMS[offer.id], res.id); return run; }
  const it = ITEMS[offer.id];
  const buff = (u, a, h) => { u.atk += a; u.hp += h; run.fx.push({ t: "buff", uid: u.uid, a, h }); };
  if (it.perk) { target.perk = it.perk; run.fx.push({ t: "perk", uid: target.uid }); }
  else { const k = has(run, "spoon") ? 2 : 1; buff(target, it.atk * k, it.hp * k); }
  return run;
}

export function move(prev, from, to) {
  if (from === to || !prev.team[from]) return null;
  const run = clone(prev);
  const a = run.team[from];
  const b = run.team[to];
  const res = b && outcome(a.id, b);
  if (res?.t === "fuse") {
    run.team[from] = null;
    smash(run, to, a, res.id);
  } else {
    run.team[to] = a;
    run.team[from] = b;
  }
  return run;
}
