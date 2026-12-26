/* Everything you can own, and what happens when two of them collide.

   Six starters, one per family. Smashing two fighters of the same tier makes
   one a tier up, chosen by their families, and it keeps doing what they did,
   only harder. Fire, Water, Sprout, Bolt and Crown can stand in for a partner. */

export const MAX_LEVEL = 3;
export const TOP_TIER = 5;

const lv = (L) => 1 + (L - 1) / 2;
const amount = (table, tier, L, pure) => Math.round(table[tier - 1] * lv(L) * (pure ? 1.5 : 1));
const many = (n, one, all) => (n === 1 ? one : n >= 4 ? all : `${n} random ${one.split(" ").pop()}s`);

/* What each family does. `pure` fighters have one family and do it half again as hard. */
export const FAMILIES = {
  bite: { name: "Bite", lean: 0.58, on: "start",
    n: (t, L, p) => [amount([2, 2, 4, 8, 14], t, L, p)], k: [1, 2, 3, 5, 5],
    t: ([n], k) => `Battle start: deal ${n} damage to ${many(k, "a random enemy", "every enemy").replace("enemys", "enemies")}.`,
    f: (x, me, [n], k) => x.group(() => x.some(x.enemies(me), k).forEach((u) => x.hit(me, u, n))) },
  shell: { name: "Shell", lean: 0.4, on: "hurt",
    n: (t, L, p) => [amount([1, 3, 6, 12, 22], t, L, p)],
    t: ([n]) => `Hit in a clash: deal ${n} back, even when knocked out.`,
    f: (x, me, [n]) => x.hit(me, x.enemies(me)[0], n) },
  grow: { name: "Grow", lean: 0.47, on: "end",
    n: (t, L, p) => [amount([1, 2, 4, 7, 12], t, L, p), amount([1, 3, 5, 9, 15], t, L, p)],
    t: ([a, h]) => `Round end: gain +${a}/+${h} for good.`,
    f: (g, me, [a, h]) => g.buff(me, a, h) },
  spook: { name: "Spook", lean: 0.48, on: "faint",
    n: (t, L, p) => [amount([2, 4, 8, 16, 30], t, L, p)],
    t: ([n]) => `Knocked out: leaves ${n}/${n} bones to fight on.`,
    f: (x, me, [n]) => x.summon(me, "bones", n, n) },
  fury: { name: "Fury", lean: 0.5, on: "attack",
    n: (t, L, p) => [amount([1, 2, 4, 7, 13], t, L, p)],
    t: ([n]) => `Each attack: gain +${n}/+${n} first.`,
    f: (x, me, [n]) => x.buff(me, me, n, n) },
  team: { name: "Team", lean: 0.46, on: "start",
    n: (t, L, p) => [amount([1, 2, 3, 6, 11], t, L, p), amount([1, 2, 4, 8, 14], t, L, p)], k: [1, 2, 4, 4, 4],
    t: ([a, h], k) => `Battle start: ${many(k, "a random friend", "all friends")} ${k === 1 ? "gains" : "gain"} +${a}/+${h}.`,
    f: (x, me, [a, h], k) => x.group(() => x.some(x.friends(me), k).forEach((u) => x.buff(me, u, a, h))) },
};

export const FIGHTERS = {};
const POINTS = [5, 12, 26, 56, 110];
const F = (tier, id, e, name, fams, stats) => {
  const list = fams.split(" ");
  const pure = tier > 1 && list.length === 1;
  const lean = list.reduce((n, f) => n + FAMILIES[f].lean, 0) / list.length;
  const atk = stats ? stats[0] : Math.round(POINTS[tier - 1] * lean);
  FIGHTERS[id] = {
    id, e, name, tier, fams: list, kind: "fighter", atk, hp: stats ? stats[1] : POINTS[tier - 1] - atk,
    abs: list.map((f) => {
      const { on, n, k, t, f: act } = FAMILIES[f];
      const count = k && k[tier - 1];
      return { on, n: (L) => n(tier, L, pure), t: (L) => t(n(tier, L, pure), count), f: (c, me, L) => act(c, me, n(tier, L, pure), count) };
    }),
  };
};

/* ---- Tier 1: what every run starts with ---- */
F(1, "snake", "🐍", "Snake", "bite", [3, 2]);
F(1, "turtle", "🐢", "Turtle", "shell", [1, 5]);
F(1, "chick", "🐣", "Chick", "grow", [2, 2]);
F(1, "ghost", "👻", "Ghost", "spook", [2, 2]);
F(1, "dog", "🐶", "Good Boy", "fury", [2, 3]);
F(1, "bee", "🐝", "Bee", "team", [2, 2]);
export const STARTERS = Object.keys(FIGHTERS);
const LONE = Object.fromEntries(STARTERS.map((id) => [FIGHTERS[id].fams[0], id]));

const key = (a, b) => (a < b ? `${a}+${b}` : `${b}+${a}`);
const TABLE = new Map();
export const RECIPES = []; // { out, a, b } for tier 2, { out, fams, tier } above that
const pair = (a, b, out) => { TABLE.set(key(a, b), out); RECIPES.push({ a, b, out }); };

/* ---- Tier 2 ---- */
[ // two starters: does what both did
  ["croc", "🐊", "Crocodile", "bite shell"], ["scorpion", "🦂", "Scorpion", "bite spook"], ["mosquito", "🦟", "Mosquito", "bite team"],
  ["lizard", "🦎", "Lizard", "grow bite"], ["wolf", "🐺", "Wolf", "fury bite"], ["snail", "🐌", "Snail", "grow shell"],
  ["tomb", "🪦", "Tombstone", "shell spook"], ["hedgehog", "🦔", "Hedgehog", "shell fury"], ["ladybug", "🐞", "Ladybug", "team shell"],
  ["owl", "🦉", "Owl", "spook grow"], ["rooster", "🐓", "Rooster", "fury grow"], ["butterfly", "🦋", "Butterfly", "team grow"],
  ["bat", "🦇", "Bat", "spook fury"], ["fairy", "🧚", "Fairy", "team spook"], ["bear", "🐻", "Bear", "fury team"],
].forEach(([id, e, name, fams]) => { F(2, id, e, name, fams); const [a, b] = fams.split(" "); pair(LONE[a], LONE[b], id); });
[ // a starter and an item: does what the starter did, harder
  ["dragon", "🐲", "Dragon", "snake", "fire"], ["blowfish", "🐡", "Blowfish", "snake", "drop"], ["bug", "🐛", "Caterpillar", "snake", "sprout"],
  ["volcano", "🌋", "Volcano Turtle", "turtle", "fire"], ["crab", "🦀", "Crab", "turtle", "drop"], ["cactus", "🌵", "Cactus", "turtle", "sprout"],
  ["fried", "🍳", "Fried Egg", "chick", "fire"], ["duck", "🦆", "Duck", "chick", "drop"], ["chicken", "🐔", "Chicken", "chick", "sprout"],
  ["pumpkin", "🎃", "Pumpkin", "ghost", "fire"], ["snowman", "⛄", "Snowman", "ghost", "drop"], ["mushroom", "🍄", "Mushroom", "ghost", "sprout"],
  ["hotdog", "🌭", "Hot Dog", "dog", "fire"], ["seal", "🦭", "Seal", "dog", "drop"], ["boar", "🐗", "Boar", "dog", "sprout"],
  ["candle", "🕯️", "Beeswax Candle", "bee", "fire"], ["honey", "🍯", "Honey", "bee", "drop"], ["sunflower", "🌻", "Sunflower", "bee", "sprout"],
].forEach(([id, e, name, a, b]) => { F(2, id, e, name, FIGHTERS[a].fams[0]); pair(a, b, id); });

/* ---- Tiers 3 and 4: one for every pair of families ---- */
const byFams = (tier, rows) => rows.forEach(([id, e, name, fams]) => {
  F(tier, id, e, name, fams);
  const [a, b = a] = fams.split(" ");
  TABLE.set(`${tier}:${key(a, b)}`, id);
  RECIPES.push({ out: id, tier: tier - 1, fams: [a, b] });
});
byFams(3, [
  ["trex", "🦖", "T. Rex", "bite"], ["castle", "🏰", "Walking Castle", "shell"], ["tree", "🌳", "Big Tree", "grow"],
  ["devil", "😈", "Little Devil", "spook"], ["tiger", "🐯", "Tiger", "fury"], ["unicorn", "🦄", "Unicorn", "team"],
  ["longneck", "🦕", "Long Neck", "shell bite"], ["eagle", "🦅", "Eagle", "bite grow"], ["vampire", "🧛", "Vampire", "bite spook"],
  ["shark", "🦈", "Shark", "fury bite"], ["ninja", "🥷", "Ninja", "team bite"], ["elephant", "🐘", "Elephant", "grow shell"],
  ["stone", "🗿", "Stone Face", "shell spook"], ["rhino", "🦏", "Rhino", "shell fury"], ["robot", "🤖", "Robot", "team shell"],
  ["zombie", "🧟", "Zombie", "spook grow"], ["gorilla", "🦍", "Gorilla", "fury grow"], ["panda", "🐼", "Panda", "grow team"],
  ["ogre", "👹", "Ogre", "fury spook"], ["wizard", "🧙", "Wizard", "spook team"], ["lion", "🦁", "Lion", "team fury"],
]);
byFams(4, [
  ["elder", "🐉", "Elder Dragon", "bite"], ["mountain", "⛰️", "The Mountain", "shell"], ["world", "🌍", "The Whole World", "grow"],
  ["nightmare", "👺", "Nightmare", "spook"], ["sharknado", "🌪️", "Sharknado", "fury"], ["genie", "🧞", "Genie", "team"],
  ["rocket", "🚀", "Rocket", "bite shell"], ["comet", "☄️", "Extinction", "bite grow"], ["ufo", "🛸", "UFO", "spook bite"],
  ["glitch", "👾", "Glitch", "fury bite"], ["hero", "🦸", "Superhero", "team bite"], ["whale", "🐋", "Whale", "grow shell"],
  ["saturn", "🪐", "Angry Planet", "shell spook"], ["mammoth", "🦣", "Mammoth", "shell fury"], ["santa", "🎅", "Santa", "team shell"],
  ["alien", "👽", "Alien", "spook grow"], ["kraken", "🐙", "Kraken", "fury grow"], ["rainbow", "🌈", "Rainbow", "team grow"],
  ["clown", "🤡", "Evil Clown", "fury spook"], ["crystal", "🔮", "Crystal Ball", "spook team"], ["rockstar", "🧑‍🎤", "Rock Star", "team fury"],
]);

/* ---- Tier 5: the end of the line ---- */
F(5, "bang", "💥", "The Big Bang", "bite fury");
F(5, "galaxy", "🌌", "Everything", "grow shell");
F(5, "poop", "💩", "Regret", "spook team");
const finale = (a, b) => [["bang", ["bite", "fury"]], ["galaxy", ["shell", "grow"]], ["poop", ["spook", "team"]]].find(([, fs]) => fs.includes(a) || fs.includes(b))[0];
["bang", "galaxy", "poop"].forEach((out) => RECIPES.push({ out, tier: 4, fams: FIGHTERS[out].fams }));

export const FUSIONS = Object.keys(FIGHTERS).filter((id) => FIGHTERS[id].tier > 1);

/* Not a real fighter: what Spook leaves behind. */
FIGHTERS.bones = { id: "bones", e: "🦴", name: "Bones", tier: 0, fams: [], abs: [], kind: "fighter", atk: 1, hp: 1 };

/* Items. `mate` is the tier they can be smashed with; on anyone else they are
   food. `from` is the best tier you must have smashed before they turn up. */
export const ITEMS = {};
const I = (id, e, name, from, cost, text, fx) => { ITEMS[id] = { id, e, name, from, cost, text, atk: 0, hp: 0, ...fx, kind: "item" }; };
I("fire", "🔥", "Fire", 1, 3, "Smash it with a starter, or feed it for +2 attack.", { mate: 1, atk: 2 });
I("drop", "💧", "Water", 1, 3, "Smash it with a starter, or feed it for +3 health.", { mate: 1, hp: 3 });
I("sprout", "🌱", "Sprout", 1, 3, "Smash it with a starter, or feed it for +1/+2.", { mate: 1, atk: 1, hp: 2 });
I("bolt", "⚡", "Bolt", 2, 6, "Smashes any tier 2 fighter up to tier 3. Feeds the rest +3/+3.", { mate: 2, atk: 3, hp: 3 });
I("shield", "🛡️", "Shield", 2, 3, "Holds it: blocks the first hit each battle.", { perk: "shield" });
I("crown", "👑", "Crown", 3, 9, "Smashes any tier 3 fighter up to tier 4. Feeds the rest +5/+5.", { mate: 3, atk: 5, hp: 5 });
I("skull", "💀", "Skull", 3, 5, "Holds it: anything it hits in a clash is knocked out.", { perk: "skull" });

export const THINGS = { ...FIGHTERS, ...ITEMS };

/** What two different things make when smashed, or null. */
export function react(a, b) {
  if (a === b) return null;
  const exact = TABLE.get(key(a, b));
  if (exact) return exact;
  const [p, q] = [THINGS[a], THINGS[b]];
  if (p.kind === "item" && q.kind === "item") return null;
  const f = p.kind === "item" ? q : p;
  const mate = f === p ? q : p;
  if (f.tier < 2 || f.tier >= TOP_TIER || (mate.kind === "item" ? mate.mate : mate.tier) !== f.tier) return null;
  const [x, y] = [f.fams[0], mate.kind === "item" ? f.fams[0] : mate.fams[0]];
  return f.tier === 4 ? finale(x, y) : TABLE.get(`${f.tier + 1}:${key(x, y)}`);
}
/** Extra stats a smash gives on top of everything both sides had. */
export const bonusFor = (tier) => [0, 0, 1, 2, 4, 8][tier];
export const bestTier = (ids) => Math.max(...ids.map((id) => FIGHTERS[id].tier));
export const describe = (id, lvl = 1) => { const d = THINGS[id]; return d.kind === "item" ? d.text : d.abs.map((a) => a.t(lvl)).join(" "); };
