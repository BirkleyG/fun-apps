import { FIGHTERS } from "./data.js";
import { makeRng } from "./rng.js";

const MAX_CLASHES = 40;
const MAX_LINE = 8;

/**
 * Plays out a whole fight and returns the script for it.
 * Deterministic: the same teams and seed give the same fight on every device.
 * Teams are arrays of fighters (or null); index 0 is the front.
 */
export function fight(teamA, teamB, seed) {
  const rng = makeRng(seed);
  const events = [];
  let uid = 0;
  let groupId = 0;
  let grouping = false;
  const emit = (ev) => { if (!grouping) groupId += 1; events.push({ ...ev, g: groupId }); };

  const spawn = (side, d, extra = {}) => ({
    uid: (uid += 1), side, id: d.id, lvl: d.lvl || 1, atk: d.atk, hp: d.hp, maxHp: d.hp,
    perk: d.perk || null, shield: d.perk === "shield", frozen: 0, dead: false, revived: false, ...extra,
  });
  const line = [teamA, teamB].map((team, side) => team.filter(Boolean).map((d) => spawn(side, d)));
  const snap = (u) => ({ uid: u.uid, side: u.side, id: u.id, lvl: u.lvl, atk: u.atk, hp: u.hp, perk: u.perk, shield: u.shield });
  const opening = line.map((l) => l.map(snap));

  const alive = (u) => u && !u.dead && u.hp > 0;
  const x = {
    group(fn) { if (grouping) { fn(); return; } groupId += 1; grouping = true; fn(); grouping = false; },
    enemies: (me) => line[1 - me.side].filter(alive),
    friends: (me) => line[me.side].filter((u) => u !== me && alive(u)),
    behind(me, k) { const i = line[me.side].indexOf(me); return line[me.side].slice(i + 1).filter(alive).slice(0, k); },
    rand: (arr) => (arr.length ? rng.pick(arr) : null),
    some: (arr, k) => rng.some(arr, k),
    hit(src, u, n, kind = "shot") {
      if (!u || u.dead || n <= 0) return 0;
      if (u.shield) { u.shield = false; emit({ t: "block", src: src.uid, u: u.uid, kind }); return 0; }
      const lethal = kind === "clash" && (src.perk === "skull" || src.id === "scorpion");
      const dmg = lethal ? Math.max(n, u.hp) : n;
      u.hp -= dmg;
      emit({ t: "dmg", src: src.uid, u: u.uid, n: dmg, hp: Math.max(0, u.hp), kind, lethal });
      if (u.hp > 0) pending.push(u);
      return dmg;
    },
    buff(src, u, a, h) {
      if (!u || u.dead) return;
      const atk = Math.max(1, u.atk + a);
      const da = atk - u.atk;
      u.atk = atk; u.hp += h; u.maxHp += h;
      if (da || h) emit({ t: "buff", src: src.uid, u: u.uid, a: da, h, atk: u.atk, hp: u.hp });
    },
    shield(src, u) { if (u && !u.shield) { u.shield = true; emit({ t: "shield", src: src.uid, u: u.uid }); } },
    freeze(src, u, n) { if (u) { u.frozen += n; emit({ t: "freeze", src: src.uid, u: u.uid }); } },
    summon(me, id, atk, hp, extra = {}) {
      const l = line[me.side];
      if (l.filter((u) => !u.dead).length >= MAX_LINE) return;
      const at = me.dead && me.slot !== undefined ? Math.min(me.slot, l.length) : l.length;
      const u = spawn(me.side, { id, atk, hp, lvl: extra.lvl || 1 }, extra);
      l.splice(at, 0, u);
      emit({ t: "summon", u: snap(u), at });
    },
  };

  const pending = []; // survivors with a "hurt" reaction waiting
  const trigger = (u, on, ev) => {
    const ab = FIGHTERS[u.id].ab;
    if (ab && ab.on === on) { emit({ t: "cast", u: u.uid }); ab.f(x, u, u.lvl, ev); }
  };

  // Settle knock-outs and reactions until nothing else happens.
  const settle = () => {
    for (let guard = 0; guard < 200; guard += 1) {
      const fallen = [0, 1].flatMap((s) => line[s].filter((u) => !u.dead && u.hp <= 0));
      if (fallen.length) {
        x.group(() => fallen.forEach((u) => { u.dead = true; emit({ t: "ko", u: u.uid }); }));
        fallen.forEach((u) => { u.slot = line[u.side].indexOf(u); });
        // back to front, so removing one does not shift the next one's place
        [...fallen].sort((a, b) => b.slot - a.slot).forEach((u) => line[u.side].splice(u.slot, 1));
        [...fallen].sort((a, b) => b.slot - a.slot).forEach((u) => {
          trigger(u, "faint");
          if (u.perk === "moon") x.summon(u, "ghost", 3, 3);
          line[u.side].filter(alive).forEach((f) => { if (FIGHTERS[f.id].ab?.on === "friendFaint" && !f.used) trigger(f, "friendFaint", u); });
        });
        continue;
      }
      const u = pending.shift();
      if (!u) return;
      if (alive(u) && line[1 - u.side].length) trigger(u, "hurt");
    }
  };

  // Openers, strongest first; ties broken by the seed so neither side is favoured.
  const openers = line.flat().map((u) => ({ u, k: u.atk + rng.next() })).sort((a, b) => b.k - a.k);
  openers.forEach(({ u }) => {
    if (!alive(u)) return;
    if (u.perk === "bolt" && x.enemies(u).length) { emit({ t: "cast", u: u.uid }); x.hit(u, x.rand(x.enemies(u)), 4); settle(); }
    if (alive(u) && x.enemies(u).length) { trigger(u, "start"); settle(); }
  });

  let clashes = 0;
  while (line[0].length && line[1].length && clashes < MAX_CLASHES) {
    clashes += 1;
    const [a, b] = [line[0][0], line[1][0]];
    const on = [a, b].map((u) => { if (u.frozen > 0) { u.frozen -= 1; return false; } return true; });
    const pair = [[a, b, on[0]], [b, a, on[1]]];
    pair.forEach(([u, , can]) => { if (can && alive(u)) trigger(u, "attack"); });
    x.group(() => {
      emit({ t: "clash", a: a.uid, b: b.uid, on });
      const hits = pair.map(([u, , can]) => (can ? u.atk : 0));
      pair.forEach(([u, v], i) => x.hit(u, v, hits[i], "clash"));
      if (clashes > 25) pair.forEach(([u]) => x.hit(u, u, clashes - 25, "tired"));
    });
    pair.forEach(([u, v, can]) => { if (can && alive(u) && v.hp <= 0) trigger(u, "kill"); });
    pair.forEach(([u, , can]) => { const f = line[u.side][1]; if (can && alive(f)) trigger(f, "ahead", u); });
    settle();
  }

  const left = line.map((l) => l.filter(alive).length);
  const winner = left[0] && !left[1] ? 0 : left[1] && !left[0] ? 1 : -1;
  return { opening, events, winner, left };
}
