/* Everything you can own, and what happens when two of them collide.

   Twelve archetypes, each with one starter. A run is played with a deck of six.
   Smashing two fighters of the same tier makes one a tier up that belongs to
   both archetypes. Strength comes from fielding fighters whose archetypes match
   (see PACK), far more than from the tier itself, and every fighter costs the same. */

export const MAX_LEVEL = 3;
export const TOP_TIER = 4;
export const DECK_SIZE = 6;

/* Points of one archetype on the team needed for its first, second and third boost. */
export const PACK = [2, 3, 5];
export const packLevel = (points) => PACK.filter((n) => points >= n).length;

const some = (x, me, us, k, fn) => x.group(() => x.some(us, k).forEach(fn));

const GROW_CAP = 10; // Growers get big, not endless

/* n: strength by tier. boost: added to n for every member by pack level.
   on: battle triggers start, attack, hurt, faint, friendFaint, clash; shop trigger end;
   "armor" is read directly by the fight. */
export const ARCHETYPES = {
  summon: { name: "Summoner", adj: "Haunted", pal: "venge", lean: 0.45, on: "faint", n: [1, 2, 2, 3], boost: [1, 2, 5],
    t: (n) => `Knocked out: leaves ${n}/${n} bones to fight on.`, f: (x, me, n) => x.summon(me, "bones", n, n) },
  tank: { name: "Tank", adj: "Armored", pal: "heal", lean: 0.35, on: "armor", n: [1, 1, 2, 2], boost: [1, 2, 3],
    t: (n) => `Takes ${n} less damage from every hit.` },
  grow: { name: "Grower", adj: "Growing", pal: "bank", lean: 0.48, on: "end", n: [1, 1, 1, 2], boost: [1, 2, 3],
    t: (n) => `Round end: gain +${n}/+${n} for good, up to +${GROW_CAP} in all.`, f: (g, me, n) => g.grow(me, n, GROW_CAP) },
  blast: { name: "Blaster", adj: "Exploding", pal: "venom", lean: 0.55, on: "start", n: [1, 1, 1, 2], boost: [1, 2, 3],
    t: (n) => `Battle start: deal ${n} damage to 2 random enemies.`, f: (x, me, n) => some(x, me, x.enemies(me), 2, (u) => x.hit(me, u, n)) },
  brawl: { name: "Brawler", adj: "Angry", pal: "heal", lean: 0.5, on: "attack", n: [2, 3, 4, 5], boost: [2, 4, 8],
    t: (n) => `Each attack: gain +${n} attack first.`, f: (x, me, n) => x.buff(me, me, n, 0) },
  cheer: { name: "Cheerleader", adj: "Cheerful", pal: "brawl", lean: 0.42, on: "start", n: [1, 1, 1, 2], boost: [1, 1, 2],
    t: (n) => `Battle start: give 2 random friends +${n}/+${n}.`, f: (x, me, n) => some(x, me, x.friends(me), 2, (u) => x.buff(me, u, n, n)) },
  heal: { name: "Healer", adj: "Gentle", pal: "tank", lean: 0.38, on: "clash", n: [2, 3, 3, 4], boost: [2, 5, 9],
    t: (n) => `After every clash: heal your most hurt fighter by ${n}.`, f: (x, me, n) => x.heal(me, n) },
  thorn: { name: "Prickler", adj: "Spiky", pal: "tank", lean: 0.42, on: "hurt", n: [1, 2, 2, 3], boost: [1, 3, 6],
    t: (n) => `Hit in a clash: deal ${n} back, even when knocked out.`, f: (x, me, n) => x.hit(me, x.enemies(me)[0], n) },
  venom: { name: "Poisoner", adj: "Toxic", pal: "tank", lean: 0.45, on: "start", n: [1, 1, 1, 2], boost: [1, 2, 3],
    t: (n) => `Battle start: poison the healthiest enemy. It loses ${n} health after every clash, and half the poison moves on when it falls.`, f: (x, me, n) => x.poison(me, n) },
  venge: { name: "Avenger", adj: "Vengeful", pal: "summon", lean: 0.5, on: "friendFaint", n: [1, 1, 1, 2], boost: [1, 2, 3],
    t: (n) => `A friend is knocked out: gain +${n}/+${n}.`, f: (x, me, n) => x.buff(me, me, n, n) },
  snipe: { name: "Sniper", adj: "Sneaky", pal: "thorn", lean: 0.5, on: "clash", n: [2, 2, 3, 3], boost: [1, 2, 4],
    t: (n) => `After every clash, from behind the front: deal ${n} to a random enemy.`, f: (x, me, n) => { if (!x.isFront(me)) some(x, me, x.enemies(me), 1, (u) => x.hit(me, u, n)); } },
  bank: { name: "Banker", adj: "Golden", pal: "grow", lean: 0.45, on: "end", n: [1, 1, 1, 2], boost: [1, 1, 2],
    t: (n) => `Round end: ${n} extra coin${n === 1 ? "" : "s"} next round (up to 4 from your team).`, f: (g, me, n) => g.save(n) },
};
export const ARCH_IDS = Object.keys(ARCHETYPES);

/* A fighter made of the same archetype twice does it half again as hard. */
const amount = (arch, tier, lvl, pack, pure) => {
  const a = ARCHETYPES[arch];
  return Math.round((a.n[tier - 1] * (pure ? 1.5 : 1) + (pack ? a.boost[pack - 1] : 0)) * (1 + (lvl - 1) / 2));
};

export const FIGHTERS = {};
const TOTAL = [6, 8, 9, 10]; // attack plus health, fresh from the shop
function add(tier, id, e, name, kinds, extra = {}) {
  const pure = kinds.length === 2 && kinds[0] === kinds[1];
  const arch = pure ? [kinds[0]] : kinds;
  const lean = arch.reduce((n, a) => n + ARCHETYPES[a].lean, 0) / arch.length;
  const atk = Math.max(1, Math.round(TOTAL[tier - 1] * lean));
  const points = {};
  kinds.forEach((a) => { points[a] = (points[a] || 0) + 1; }); // one each at any tier, two if doubled up
  FIGHTERS[id] = {
    id, base: id, e, name, tier, arch, main: kinds[0], points, kind: "fighter", atk, hp: TOTAL[tier - 1] - atk, ...extra,
    abs: arch.map((a) => ({
      arch: a, on: ARCHETYPES[a].on,
      n: (lvl, pack = 0) => amount(a, tier, lvl, pack, pure),
      t: (lvl, pack = 0) => ARCHETYPES[a].t(amount(a, tier, lvl, pack, pure)),
      f: (x, me, pack) => ARCHETYPES[a].f?.(x, me, amount(a, tier, me.lvl, pack, pure)),
    })),
  };
}

/* ---- Tier 1 ---- */
export const STARTER = {};
[["summon", "ghost", "👻", "Ghost"], ["tank", "turtle", "🐢", "Turtle"], ["grow", "chick", "🐣", "Chick"], ["blast", "snake", "🐍", "Snake"],
  ["brawl", "dog", "🐶", "Good Boy"], ["cheer", "bee", "🐝", "Bee"], ["heal", "cow", "🐮", "Cow"], ["thorn", "hedgehog", "🦔", "Hedgehog"],
  ["venom", "spider", "🕷️", "Spider"], ["venge", "wolf", "🐺", "Wolf"], ["snipe", "frog", "🐸", "Frog"], ["bank", "mouse", "🐭", "Mouse"],
].forEach(([a, id, e, name]) => { STARTER[a] = id; add(1, id, e, name, [a]); });
export const STARTERS = Object.values(STARTER);
export const DEFAULT_DECK = ["snake", "turtle", "dog", "bee", "ghost", "wolf"];

const order = (a, b) => (a < b ? `${a}+${b}` : `${b}+${a}`);
const PAIRS = new Map();
/** How to make each thing: { out, a, b } for tier 2, { out, arch, tier } above that. */
export const RECIPES = [];

/* ---- Tier 2: every pair of starters has its own ---- */
const two = (a, b, id, e, name) => { add(2, id, e, name, [a, b]); PAIRS.set(order(a, b), id); RECIPES.push({ out: id, a: STARTER[a], b: a === b ? "fire" : STARTER[b] }); };
[["summon", "pumpkin", "🎃", "Pumpkin"], ["tank", "volcano", "🌋", "Volcano Turtle"], ["grow", "fried", "🍳", "Fried Egg"], ["blast", "dragon", "🐲", "Dragon"],
  ["brawl", "hotdog", "🌭", "Hot Dog"], ["cheer", "candle", "🕯️", "Beeswax Candle"], ["heal", "burger", "🍔", "Burger"], ["thorn", "cactus", "🌵", "Cactus"],
  ["venom", "scorpion", "🦂", "Scorpion"], ["venge", "fox", "🦊", "Fire Fox"], ["snipe", "salamander", "🦎", "Salamander"], ["bank", "chef", "🧑‍🍳", "Tiny Chef"],
].forEach(([a, ...d]) => two(a, a, ...d));
[["summon", "tank", "tomb", "🪦", "Tombstone"], ["grow", "summon", "owl", "🦉", "Owl"], ["summon", "blast", "worm", "🪱", "Worm"], ["summon", "brawl", "bat", "🦇", "Bat"],
  ["cheer", "summon", "fairy", "🧚", "Fairy"], ["heal", "summon", "angel", "👼", "Angel"], ["thorn", "summon", "deadrose", "🥀", "Dead Rose"], ["venom", "summon", "mushroom", "🍄", "Mushroom"],
  ["venge", "summon", "zombie", "🧟", "Zombie"], ["snipe", "summon", "eye", "👁️", "Evil Eye"], ["bank", "summon", "urn", "🏺", "Cursed Urn"],
  ["tank", "grow", "snail", "🐌", "Snail"], ["blast", "tank", "croc", "🐊", "Crocodile"], ["brawl", "tank", "boar", "🐗", "Boar"], ["cheer", "tank", "ladybug", "🐞", "Ladybug"],
  ["heal", "tank", "coconut", "🥥", "Coconut"], ["thorn", "tank", "crab", "🦀", "Crab"], ["venom", "tank", "blowfish", "🐡", "Blowfish"], ["tank", "venge", "bison", "🦬", "Bison"],
  ["snipe", "tank", "lobster", "🦞", "Lobster"], ["bank", "tank", "shell", "🐚", "Fancy Shell"],
  ["grow", "blast", "bug", "🐛", "Caterpillar"], ["brawl", "grow", "rooster", "🐓", "Rooster"], ["cheer", "grow", "butterfly", "🦋", "Butterfly"], ["heal", "grow", "milk", "🥛", "Tall Milk"],
  ["thorn", "grow", "pineapple", "🍍", "Pineapple"], ["venom", "grow", "mosquito", "🦟", "Mosquito"], ["venge", "grow", "swan", "🦢", "Furious Swan"], ["snipe", "grow", "duck", "🦆", "Duck"], ["bank", "grow", "nestegg", "🥚", "Nest Egg"],
  ["brawl", "blast", "badger", "🦡", "Honey Badger"], ["cheer", "blast", "popper", "🎉", "Party Popper"], ["heal", "blast", "teapot", "🫖", "Hot Teapot"], ["thorn", "blast", "firecracker", "🧨", "Firecracker"],
  ["venom", "blast", "acid", "🧪", "Acid"], ["venge", "blast", "leopard", "🐆", "Leopard"], ["snipe", "blast", "bow", "🏹", "Bow and Arrow"], ["bank", "blast", "slots", "🎰", "Slot Machine"],
  ["cheer", "brawl", "bear", "🐻", "Bear"], ["heal", "brawl", "steak", "🥩", "Steak"], ["thorn", "brawl", "ram", "🐏", "Ram"], ["venom", "brawl", "skunk", "🦨", "Skunk"],
  ["venge", "brawl", "raccoon", "🦝", "Raccoon"], ["snipe", "brawl", "rabbit", "🐰", "Kicking Rabbit"], ["bank", "brawl", "squirrel", "🐿️", "Squirrel"],
  ["heal", "cheer", "honey", "🍯", "Honey"], ["thorn", "cheer", "rose", "🌹", "Rose"], ["venom", "cheer", "ant", "🐜", "Fire Ant"], ["venge", "cheer", "parrot", "🦜", "Parrot"], ["snipe", "cheer", "cricket", "🦗", "Cricket"], ["bank", "cheer", "present", "🎁", "Present"],
  ["heal", "thorn", "needle", "🪡", "Needle"], ["venom", "heal", "syringe", "💉", "Syringe"], ["venge", "heal", "goat", "🐐", "Goat"], ["snipe", "heal", "icecream", "🍦", "Ice Cream"], ["bank", "heal", "cheese", "🧀", "Cheese"],
  ["venom", "thorn", "ivy", "🌿", "Poison Ivy"], ["venge", "thorn", "turkey", "🦃", "Angry Turkey"], ["snipe", "thorn", "dart", "🎯", "Dart"], ["bank", "thorn", "padlock", "🔒", "Padlock"],
  ["venge", "venom", "germ", "🦠", "Germ"], ["snipe", "venom", "squid", "🦑", "Squid"], ["bank", "venom", "web", "🕸️", "Web Store"],
  ["snipe", "venge", "eagle", "🦅", "Eagle"], ["bank", "venge", "lawsuit", "⚖️", "Lawsuit"], ["bank", "snipe", "coin", "🪙", "Lucky Coin"],
].forEach((r) => two(...r));

/* ---- Tiers 3 and 4: the one dropped onto sets the kind, the other its twist ---- */
const TALL = {
  3: { summon: [["vampire", "🧛", "Vampire"], ["wizard", "🧙", "Wizard"]], tank: [["elephant", "🐘", "Elephant"], ["stone", "🗿", "Stone Face"]], grow: [["panda", "🐼", "Panda"], ["tree", "🌳", "Tree"]],
    blast: [["trex", "🦖", "T. Rex"], ["robot", "🤖", "Robot"]], brawl: [["gorilla", "🦍", "Gorilla"], ["tiger", "🐯", "Tiger"]], cheer: [["unicorn", "🦄", "Unicorn"], ["clown", "🤡", "Clown"]],
    heal: [["doctor", "🧑‍⚕️", "Doctor"], ["koala", "🐨", "Koala"]], thorn: [["rhino", "🦏", "Rhino"], ["xmas", "🎄", "Xmas Tree"]], venom: [["devil", "😈", "Devil"], ["alien", "👽", "Alien"]],
    venge: [["shark", "🦈", "Shark"], ["ninja", "🥷", "Ninja"]], snipe: [["ufo", "🛸", "UFO"], ["cowboy", "🤠", "Cowboy"]], bank: [["prince", "🤴", "Prince"], ["pirate", "🏴‍☠️", "Pirate"]] },
  4: { summon: [["death", "☠️", "Death"]], tank: [["mountain", "🏔️", "Mountain"]], grow: [["world", "🌍", "World"]], blast: [["elder", "🐉", "Elder Dragon"]], brawl: [["sharknado", "🌪️", "Sharknado"]], cheer: [["rainbow", "🌈", "Rainbow"]],
    heal: [["genie", "🧞", "Genie"]], thorn: [["mammoth", "🦣", "Mammoth"]], venom: [["poop", "💩", "Regret"]], venge: [["ogre", "👹", "Ogre"]], snipe: [["rocket", "🚀", "Rocket"]], bank: [["king", "👑", "Crown"]] },
};
const tallId = (tier, a, b) => { const set = TALL[tier][a]; return `${set[ARCH_IDS.indexOf(b) % set.length][0]}.${b}`; };
[3, 4].forEach((tier) => ARCH_IDS.forEach((a) => {
  ARCH_IDS.forEach((b, i) => {
    const set = TALL[tier][a];
    const [base, e, name] = set[i % set.length];
    add(tier, `${base}.${b}`, e, `${a === b ? "Mega" : ARCHETYPES[b].adj} ${name}`, [a, b], { base, plain: name });
  });
  TALL[tier][a].forEach(([base]) => RECIPES.push({ out: base, tier: tier - 1, arch: a }));
}));

/** Stickers to collect. Tier 3 and 4 count once, whatever their twist. */
export const STICKERS = [...new Set(Object.values(FIGHTERS).filter((d) => d.tier > 1).map((d) => d.base))];
export const sampleOf = (base) => FIGHTERS[base] || Object.values(FIGHTERS).find((d) => d.base === base);

/* Not a real fighter: what Summoners leave behind. */
FIGHTERS.bones = { id: "bones", base: "bones", e: "🦴", name: "Bones", tier: 0, arch: [], points: {}, abs: [], kind: "fighter", atk: 1, hp: 1 };

/* Items. `from` is the best tier you must have made before they turn up. */
export const ITEMS = {};
const item = (id, e, name, from, cost, text, fx = {}) => { ITEMS[id] = { id, e, name, from, cost, text, atk: 0, hp: 0, ...fx, kind: "item" }; };
item("fire", "🔥", "Fire", 1, 3, "Smashes any fighter up a tier on its own, doubling down on its archetype.");
item("drop", "💧", "Water", 1, 2, "+3 health for good.", { hp: 3 });
item("sprout", "🌱", "Sprout", 1, 2, "+1/+2 for good.", { atk: 1, hp: 2 });
item("meat", "🍖", "Meat", 1, 2, "+2 attack for good.", { atk: 2 });
item("shield", "🛡️", "Shield", 2, 2, "Holds it: blocks the first hit each battle.", { perk: "shield" });
item("skull", "💀", "Skull", 3, 3, "Holds it: anything it hits in a clash is knocked out.", { perk: "skull" });

export const THINGS = { ...FIGHTERS, ...ITEMS };

/** What dropping `a` onto fighter `b` makes, or null. Above tier 2 the order matters. */
export function react(a, b) {
  const [p, q] = [THINGS[a], THINGS[b]];
  if (a === b || q.kind === "item" || !q.tier || q.tier >= TOP_TIER) return null;
  if (p.kind === "item" ? a !== "fire" : p.tier !== q.tier) return null;
  const from = a === "fire" ? q.main : p.main;
  return q.tier === 1 ? PAIRS.get(order(from, q.main)) : tallId(q.tier + 1, q.main, from);
}
/** Extra stats a smash gives on top of everything both sides had. */
export const bonusFor = (tier) => [0, 0, 1, 1, 2][tier];
export const bestTier = (ids) => Math.max(...ids.map((id) => FIGHTERS[id].tier));

/** Archetype points for a team, e.g. { tank: 3, heal: 1 }. */
export function countPack(team) {
  const out = {};
  team.forEach((u) => u && Object.entries(FIGHTERS[u.id].points).forEach(([a, n]) => { out[a] = (out[a] || 0) + n; }));
  return out;
}
export const describe = (id, lvl = 1, points = {}) => { const d = THINGS[id]; return d.kind === "item" ? d.text : d.abs.map((a) => a.t(lvl, packLevel(points[a.arch] || 0))).join(" "); };
