import { FIGHTERS, countPack, packLevel } from "./data.js";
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

  const spawn = (side, d) => ({
    uid: (uid += 1), side, id: d.id, lvl: d.lvl || 1, atk: d.atk, hp: d.hp, maxHp: d.hp,
    perk: d.perk || null, shield: d.perk === "shield", poison: 0, dead: false,
  });
  const line = [teamA, teamB].map((team, side) => team.filter(Boolean).map((d) => spawn(side, d)));
  const snap = (u) => ({ uid: u.uid, side: u.side, id: u.id, lvl: u.lvl, atk: u.atk, hp: u.hp, perk: u.perk, shield: u.shield });
  const opening = line.map((l) => l.map(snap));

  // Archetype boosts are set by the team you walk in with and last the whole fight.
  const packs = [teamA, teamB].map(countPack);
  const boost = (side, arch) => packLevel(packs[side][arch] || 0);
  line.flat().forEach((u) => { const ab = FIGHTERS[u.id].abs.find((a) => a.on === "armor"); if (ab) u.armor = ab.n(u.lvl, boost(u.side, ab.arch)); });

  const alive = (u) => u && !u.dead && u.hp > 0;
  const x = {
    group(fn) { if (grouping) { fn(); return; } groupId += 1; grouping = true; fn(); grouping = false; },
    enemies: (me) => line[1 - me.side].filter(alive),
    friends: (me) => line[me.side].filter((u) => u !== me && alive(u)),
    some: (arr, k) => rng.some(arr, k),
    hit(src, u, n, kind = "shot") {
      if (!u || u.dead || n <= 0) return 0;
      if (u.shield && kind !== "poison") { u.shield = false; emit({ t: "block", src: src.uid, u: u.uid, kind }); return 0; }
      const lethal = kind === "clash" && src.perk === "skull";
      const soaked = kind === "clash" || kind === "shot" ? Math.max(1, n - (u.armor || 0)) : n;
      const dmg = lethal ? Math.max(n, u.hp) : soaked;
      u.hp -= dmg;
      emit({ t: "dmg", src: src.uid, u: u.uid, n: dmg, hp: Math.max(0, u.hp), kind, lethal });
      if (kind === "clash") pending.push(u);
      return dmg;
    },
    buff(src, u, a, h) {
      if (!u || u.dead) return;
      const atk = Math.max(1, u.atk + a);
      const da = atk - u.atk;
      u.atk = atk; u.hp += h; u.maxHp += h;
      if (da || h) emit({ t: "buff", src: src.uid, u: u.uid, a: da, h, atk: u.atk, hp: u.hp });
    },
    heal(me, n) {
      const u = line[me.side].filter(alive).filter((f) => f.hp < f.maxHp).sort((a, b) => (b.maxHp - b.hp) - (a.maxHp - a.hp))[0];
      if (!u) return;
      const got = Math.min(n, u.maxHp - u.hp);
      u.hp += got;
      emit({ t: "heal", src: me.uid, u: u.uid, n: got, hp: u.hp });
    },
    poison(me, n) {
      const u = x.enemies(me).sort((a, b) => b.hp - a.hp || a.uid - b.uid)[0];
      if (u) { u.poison += n; emit({ t: "poison", src: me.uid, u: u.uid, n: u.poison }); }
    },
    isFront: (me) => line[me.side][0] === me,
    summon(me, id, atk, hp) {
      const l = line[me.side];
      if (l.filter((u) => !u.dead).length >= MAX_LINE) return;
      const at = me.dead && me.slot !== undefined ? Math.min(me.slot, l.length) : l.length;
      const u = spawn(me.side, { id, atk, hp });
      l.splice(at, 0, u);
      emit({ t: "summon", u: snap(u), at });
    },
  };

  const pending = []; // fighters with a "hurt" reaction waiting
  const trigger = (u, on) => {
    const abs = FIGHTERS[u.id].abs.filter((ab) => ab.on === on);
    if (abs.length && on !== "clash") emit({ t: "cast", u: u.uid });
    abs.forEach((ab) => ab.f(x, u, boost(u.side, ab.arch)));
  };

  // Settle knock-outs and reactions until nothing else happens.
  const settle = () => {
    for (let guard = 0; guard < 200; guard += 1) {
      const hit = pending.shift();
      if (hit) { if (x.enemies(hit).length) trigger(hit, "hurt"); continue; }
      const fallen = [0, 1].flatMap((s) => line[s].filter((u) => !u.dead && u.hp <= 0));
      if (fallen.length) {
        x.group(() => fallen.forEach((u) => { u.dead = true; emit({ t: "ko", u: u.uid }); }));
        fallen.forEach((u) => { u.slot = line[u.side].indexOf(u); });
        // back to front, so removing one does not shift the next one's place
        [...fallen].sort((a, b) => b.slot - a.slot).forEach((u) => line[u.side].splice(u.slot, 1));
        [...fallen].sort((a, b) => b.slot - a.slot).forEach((u) => {
          trigger(u, "faint");
          const rest = Math.floor(u.poison / 2);
          const next = rest && line[u.side].filter(alive).sort((a, b) => b.hp - a.hp || a.uid - b.uid)[0];
          if (next) { next.poison += rest; emit({ t: "poison", src: u.uid, u: next.uid, n: next.poison }); }
          line[u.side].filter(alive).filter((f) => f.uid !== u.uid).forEach((f) => trigger(f, "friendFaint"));
        });
        continue;
      }
      return;
    }
  };

  // Openers, strongest first; ties broken by the seed so neither side is favoured.
  const openers = line.flat().map((u) => ({ u, k: u.atk + rng.next() })).sort((a, b) => b.k - a.k);
  openers.forEach(({ u }) => {
    if (!alive(u)) return;
    if (x.enemies(u).length) { trigger(u, "start"); settle(); }
  });

  let clashes = 0;
  while (line[0].length && line[1].length && clashes < MAX_CLASHES) {
    clashes += 1;
    const [a, b] = [line[0][0], line[1][0]];
    const pair = [[a, b], [b, a]];
    pair.forEach(([u]) => trigger(u, "attack"));
    x.group(() => {
      emit({ t: "clash", a: a.uid, b: b.uid });
      const hits = pair.map(([u]) => u.atk);
      pair.forEach(([u, v], i) => x.hit(u, v, hits[i], "clash"));
      if (clashes > 25) pair.forEach(([u]) => x.hit(u, u, clashes - 25, "tired"));
    });
    settle();
    // Helpers on both sides act at the same moment, then poison ticks.
    x.group(() => line.flat().forEach((u) => { if (alive(u)) trigger(u, "clash"); }));
    settle();
    x.group(() => line.flat().forEach((u) => { if (alive(u) && u.poison) x.hit(u, u, u.poison, "poison"); }));
    settle();
  }

  const left = line.map((l) => l.filter(alive).length);
  const winner = left[0] && !left[1] ? 0 : left[1] && !left[0] ? 1 : -1;
  return { opening, events, winner, left };
}
