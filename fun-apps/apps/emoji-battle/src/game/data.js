/* Everything you can own, and what happens when two of them collide.

   Two rules, and each emoji only ever does one thing:
   - Same + same evolves. Every archetype is a line of four emojis, each doing
     exactly what the last one did, about twice as hard.
   - Two different basics make a mix that does what both of them did.
   A mix counts as both its archetypes, so it can evolve into either line. */

export const TOP_TIER = 4;
export const DECK_SIZE = 4;

/* Fighters of one archetype on the team needed for its first, second and third boost. */
export const PACK = [2, 3, 4];
export const packLevel = (count) => PACK.filter((n) => count >= n).length;
const GROW_CAP = 15; // Growers get big, not endless

const some = (x, me, us, k, fn) => x.group(() => x.some(us, k).forEach(fn));

/* line: the four forms. n: strength of each form. boost: added to n for every
   member by pack level. on: battle triggers start, attack, hurt, faint,
   friendFaint, clash; shop trigger end; "armor" is read directly by the fight. */
export const ARCHETYPES = {
  summon: { name: "Summoner", pal: "venge", lean: 0.45, on: "faint", n: [2, 4, 8, 14], boost: [1, 2, 4],
    line: [["ghost", "👻", "Ghost"], ["zombie", "🧟", "Zombie"], ["vampire", "🧛", "Vampire"], ["death", "☠️", "Death"]],
    t: (n) => `Knocked out: leaves ${n}/${n} bones to fight on.`, f: (x, me, n) => x.summon(me, "bones", n, n) },
  tank: { name: "Tank", pal: "heal", lean: 0.35, on: "armor", n: [1, 2, 4, 7], boost: [1, 2, 3],
    line: [["turtle", "🐢", "Turtle"], ["rhino", "🦏", "Rhino"], ["elephant", "🐘", "Elephant"], ["mountain", "🏔️", "Mountain"]],
    t: (n) => `Takes ${n} less damage from every hit.` },
  grow: { name: "Grower", pal: "bank", lean: 0.48, on: "end", n: [1, 2, 4, 6], boost: [1, 1, 2],
    line: [["chick", "🐣", "Chick"], ["rooster", "🐓", "Rooster"], ["turkey", "🦃", "Turkey"], ["eagle", "🦅", "Eagle"]],
    t: (n) => `Round end: gains +${n}/+${n} for good (up to +${GROW_CAP}).`, f: (g, me, n) => g.grow(me, n, GROW_CAP) },
  blast: { name: "Blaster", pal: "venom", lean: 0.55, on: "start", n: [1, 2, 4, 7], boost: [1, 2, 3],
    line: [["snake", "🐍", "Snake"], ["croc", "🐊", "Crocodile"], ["trex", "🦖", "T. Rex"], ["dragon", "🐉", "Dragon"]],
    t: (n) => `Battle start: deals ${n} damage to 2 enemies.`, f: (x, me, n) => some(x, me, x.enemies(me), 2, (u) => x.hit(me, u, n)) },
  brawl: { name: "Brawler", pal: "heal", lean: 0.5, on: "attack", n: [2, 4, 8, 14], boost: [2, 4, 7],
    line: [["dog", "🐶", "Good Boy"], ["boar", "🐗", "Boar"], ["bear", "🐻", "Bear"], ["gorilla", "🦍", "Gorilla"]],
    t: (n) => `Each attack: gains +${n} attack first.`, f: (x, me, n) => x.buff(me, me, n, 0) },
  cheer: { name: "Cheerleader", pal: "brawl", lean: 0.42, on: "start", n: [1, 2, 4, 6], boost: [1, 1, 2],
    line: [["bee", "🐝", "Bee"], ["butterfly", "🦋", "Butterfly"], ["unicorn", "🦄", "Unicorn"], ["rainbow", "🌈", "Rainbow"]],
    t: (n) => `Battle start: gives 2 friends +${n}/+${n}.`, f: (x, me, n) => some(x, me, x.friends(me), 2, (u) => x.buff(me, u, n, n)) },
  heal: { name: "Healer", pal: "tank", lean: 0.38, on: "clash", n: [2, 4, 8, 14], boost: [2, 4, 7],
    line: [["cow", "🐮", "Cow"], ["panda", "🐼", "Panda"], ["doctor", "🧑‍⚕️", "Doctor"], ["genie", "🧞", "Genie"]],
    t: (n) => `After every clash: heals your most hurt fighter by ${n}.`, f: (x, me, n) => x.heal(me, n) },
  thorn: { name: "Prickler", pal: "tank", lean: 0.42, on: "hurt", n: [1, 2, 4, 8], boost: [1, 2, 4],
    line: [["hedgehog", "🦔", "Hedgehog"], ["cactus", "🌵", "Cactus"], ["xmas", "🎄", "Xmas Tree"], ["volcano", "🌋", "Volcano"]],
    t: (n) => `Hit in a clash: deals ${n} back, even when knocked out.`, f: (x, me, n) => x.hit(me, x.enemies(me)[0], n) },
  venom: { name: "Poisoner", pal: "tank", lean: 0.45, on: "start", n: [1, 2, 4, 6], boost: [1, 1, 2],
    line: [["spider", "🕷️", "Spider"], ["scorpion", "🦂", "Scorpion"], ["alien", "👽", "Alien"], ["poop", "💩", "Regret"]],
    t: (n) => `Battle start: poisons the healthiest enemy, ${n} damage after every clash. Half passes on.`, f: (x, me, n) => x.poison(me, n) },
  venge: { name: "Avenger", pal: "summon", lean: 0.5, on: "friendFaint", n: [1, 2, 4, 6], boost: [1, 1, 2],
    line: [["wolf", "🐺", "Wolf"], ["tiger", "🐯", "Tiger"], ["lion", "🦁", "Lion"], ["ogre", "👹", "Ogre"]],
    t: (n) => `A friend is knocked out: gains +${n}/+${n}.`, f: (x, me, n) => x.buff(me, me, n, n) },
  snipe: { name: "Sniper", pal: "thorn", lean: 0.5, on: "clash", n: [1, 3, 5, 9], boost: [1, 2, 3],
    line: [["frog", "🐸", "Frog"], ["ninja", "🥷", "Ninja"], ["robot", "🤖", "Robot"], ["ufo", "🛸", "UFO"]],
    t: (n) => `After every clash, if not in front: deals ${n} to an enemy.`, f: (x, me, n) => { if (!x.isFront(me)) some(x, me, x.enemies(me), 1, (u) => x.hit(me, u, n)); } },
  bank: { name: "Banker", pal: "grow", lean: 0.45, on: "end", n: [1, 2, 3, 4], boost: [1, 1, 2],
    line: [["mouse", "🐭", "Mouse"], ["chef", "🧑‍🍳", "Tiny Chef"], ["prince", "🤴", "Prince"], ["king", "👑", "Crown"]],
    t: (n) => `Round end: ${n} extra coin${n === 1 ? "" : "s"} next round (team limit 4).`, f: (g, me, n) => g.save(n) },
};
export const ARCH_IDS = Object.keys(ARCHETYPES);

export const FIGHTERS = {};
const TOTAL = [6, 9, 13, 18]; // attack plus health, fresh from the shop
/* `form` is which column of n the abilities use: a mix does both jobs like a basic would. */
function add(tier, id, e, name, arch, form = tier) {
  const lean = arch.reduce((n, a) => n + ARCHETYPES[a].lean, 0) / arch.length;
  const atk = Math.max(1, Math.round(TOTAL[tier - 1] * lean));
  FIGHTERS[id] = {
    id, e, name, tier, arch, kind: "fighter", atk, hp: TOTAL[tier - 1] - atk,
    abs: arch.map((a) => {
      const { on, n, boost, t, f } = ARCHETYPES[a];
      const num = (pack = 0) => n[form - 1] + (pack ? boost[pack - 1] : 0);
      return { arch: a, on, n: num, t: (pack) => t(num(pack)), f: (x, me, pack) => f?.(x, me, num(pack)) };
    }),
  };
}
export const LINES = {};
ARCH_IDS.forEach((a) => { LINES[a] = ARCHETYPES[a].line.map(([id, e, name], i) => { add(i + 1, id, e, name, [a]); return id; }); });
export const STARTERS = ARCH_IDS.map((a) => LINES[a][0]);
export const DEFAULT_DECK = ["snake", "dog", "bee", "ghost"];

const order = (a, b) => (a < b ? `${a}+${b}` : `${b}+${a}`);
const MIXES = new Map();
[["summon", "tank", "tomb", "🪦", "Tombstone"], ["grow", "summon", "owl", "🦉", "Owl"], ["summon", "blast", "worm", "🪱", "Worm"], ["summon", "brawl", "bat", "🦇", "Bat"],
  ["cheer", "summon", "fairy", "🧚", "Fairy"], ["heal", "summon", "angel", "👼", "Angel"], ["thorn", "summon", "deadrose", "🥀", "Dead Rose"], ["venom", "summon", "mushroom", "🍄", "Mushroom"],
  ["venge", "summon", "imp", "👿", "Imp"], ["snipe", "summon", "eye", "👁️", "Evil Eye"], ["bank", "summon", "urn", "🏺", "Cursed Urn"],
  ["tank", "grow", "snail", "🐌", "Snail"], ["blast", "tank", "dino", "🦕", "Dino"], ["brawl", "tank", "hippo", "🦛", "Hippo"], ["cheer", "tank", "ladybug", "🐞", "Ladybug"],
  ["heal", "tank", "coconut", "🥥", "Coconut"], ["thorn", "tank", "crab", "🦀", "Crab"], ["venom", "tank", "blowfish", "🐡", "Blowfish"], ["tank", "venge", "bison", "🦬", "Bison"],
  ["snipe", "tank", "lobster", "🦞", "Lobster"], ["bank", "tank", "shell", "🐚", "Fancy Shell"],
  ["grow", "blast", "bug", "🐛", "Caterpillar"], ["brawl", "grow", "kanga", "🦘", "Kangaroo"], ["cheer", "grow", "sunflower", "🌻", "Sunflower"], ["heal", "grow", "milk", "🥛", "Tall Milk"],
  ["thorn", "grow", "pineapple", "🍍", "Pineapple"], ["venom", "grow", "mosquito", "🦟", "Mosquito"], ["venge", "grow", "swan", "🦢", "Furious Swan"], ["snipe", "grow", "duck", "🦆", "Duck"], ["bank", "grow", "nestegg", "🥚", "Nest Egg"],
  ["brawl", "blast", "badger", "🦡", "Honey Badger"], ["cheer", "blast", "popper", "🎉", "Party Popper"], ["heal", "blast", "teapot", "🫖", "Hot Teapot"], ["thorn", "blast", "firecracker", "🧨", "Firecracker"],
  ["venom", "blast", "acid", "🧪", "Acid"], ["venge", "blast", "leopard", "🐆", "Leopard"], ["snipe", "blast", "bow", "🏹", "Bow and Arrow"], ["bank", "blast", "slots", "🎰", "Slot Machine"],
  ["cheer", "brawl", "drum", "🥁", "Drum"], ["heal", "brawl", "steak", "🥩", "Steak"], ["thorn", "brawl", "ram", "🐏", "Ram"], ["venom", "brawl", "skunk", "🦨", "Skunk"],
  ["venge", "brawl", "raccoon", "🦝", "Raccoon"], ["snipe", "brawl", "rabbit", "🐰", "Kicking Rabbit"], ["bank", "brawl", "squirrel", "🐿️", "Squirrel"],
  ["heal", "cheer", "honey", "🍯", "Honey"], ["thorn", "cheer", "rose", "🌹", "Rose"], ["venom", "cheer", "ant", "🐜", "Fire Ant"], ["venge", "cheer", "parrot", "🦜", "Parrot"], ["snipe", "cheer", "cricket", "🦗", "Cricket"], ["bank", "cheer", "present", "🎁", "Present"],
  ["heal", "thorn", "needle", "🪡", "Needle"], ["venom", "heal", "syringe", "💉", "Syringe"], ["venge", "heal", "goat", "🐐", "Goat"], ["snipe", "heal", "icecream", "🍦", "Ice Cream"], ["bank", "heal", "cheese", "🧀", "Cheese"],
  ["venom", "thorn", "ivy", "🌿", "Poison Ivy"], ["venge", "thorn", "dagger", "🗡️", "Dagger"], ["snipe", "thorn", "dart", "🎯", "Dart"], ["bank", "thorn", "padlock", "🔒", "Padlock"],
  ["venge", "venom", "germ", "🦠", "Germ"], ["snipe", "venom", "squid", "🦑", "Squid"], ["bank", "venom", "web", "🕸️", "Web Store"],
  ["snipe", "venge", "jaws", "🦈", "Shark"], ["bank", "venge", "lawsuit", "⚖️", "Lawsuit"], ["bank", "snipe", "coin", "🪙", "Lucky Coin"],
].forEach(([a, b, id, e, name]) => { add(2, id, e, name, [a, b], 1); MIXES.set(order(a, b), id); });
/** The two basics behind a mix. */
export const partsOf = (id) => FIGHTERS[id].arch.map((a) => LINES[a][0]);
export const MIX_IDS = [...MIXES.values()];
/** Everything there is to discover. */
export const STICKERS = [...ARCH_IDS.flatMap((a) => LINES[a].slice(1)), ...MIX_IDS];

/* Not a real fighter: what Summoners leave behind. */
FIGHTERS.bones = { id: "bones", e: "🦴", name: "Bones", tier: 0, arch: [], abs: [], kind: "fighter", atk: 1, hp: 1 };

/* Items. `from` is the best tier you must have made before they turn up. */
export const ITEMS = {};
const item = (id, e, name, from, cost, text, fx = {}) => { ITEMS[id] = { id, e, name, from, cost, text, atk: 0, hp: 0, ...fx, kind: "item" }; };
item("fire", "🔥", "Fire", 1, 3, "Evolves any basic fighter, no twin needed.");
item("drop", "💧", "Water", 1, 2, "+3 health for good.", { hp: 3 });
item("sprout", "🌱", "Sprout", 1, 2, "+1/+2 for good.", { atk: 1, hp: 2 });
item("meat", "🍖", "Meat", 1, 2, "+2 attack for good.", { atk: 2 });
item("shield", "🛡️", "Shield", 2, 2, "Holds it: blocks the first hit each battle.", { perk: "shield" });
item("skull", "💀", "Skull", 3, 3, "Holds it: anything it hits in a clash is knocked out.", { perk: "skull" });

export const THINGS = { ...FIGHTERS, ...ITEMS };

/** What dropping `a` onto fighter `b` makes, or null. */
export function react(a, b) {
  const [p, q] = [THINGS[a], THINGS[b]];
  if (q.kind === "item" || !q.tier || q.tier >= TOP_TIER) return null;
  if (a === "fire") return q.tier === 1 ? LINES[q.arch[0]][1] : null;
  if (p.kind === "item" || p.tier !== q.tier) return null;
  const shared = q.arch.find((x) => p.arch.includes(x));
  if (shared) return LINES[shared][q.tier];
  return q.tier === 1 ? MIXES.get(order(p.arch[0], q.arch[0])) : null;
}
/** Extra attack and health a smash gives on top of everything both sides had. */
export const SMASH_BONUS = 1;
export const bestTier = (ids) => Math.max(...ids.map((id) => FIGHTERS[id].tier));

/** How many fighters of each archetype a team has, e.g. { tank: 3, heal: 1 }. */
export function countPack(team) {
  const out = {};
  team.forEach((u) => u && FIGHTERS[u.id].arch.forEach((a) => { out[a] = (out[a] || 0) + 1; }));
  return out;
}
export const describe = (id, counts = {}) => { const d = THINGS[id]; return d.kind === "item" ? d.text : d.abs.map((a) => a.t(packLevel(counts[a.arch] || 0))).join(" "); };

/* Treats: pick one of three now and then during a run. They only change the shop. */
export const TREATS = {
  purse: { e: "👛", name: "Fat Purse", text: "1 more coin every round." },
  gym: { e: "🏋️", name: "Gym Pass", text: "Fighters you buy arrive with +1/+1." },
  hammer: { e: "🔨", name: "Big Hammer", text: "Every smash gives +2/+2 more." },
  magnet: { e: "🧲", name: "Magnet", text: "Your first 2 rerolls each round are free." },
  balloon: { e: "🎈", name: "Balloon", text: "Every smash also gives your other fighters +1/+1." },
  medal: { e: "🥇", name: "Gold Medal", text: "Round end: your front fighter gains +2/+3." },
  coupon: { e: "🎟️", name: "Coupon", text: "Items cost 1 less." },
  spoon: { e: "🥄", name: "Giant Spoon", text: "Meat, Water and Sprout work twice as well." },
  photo: { e: "📸", name: "Team Photo", text: "Round end with five fighters: everyone gains +1/+1." },
  match: { e: "🪔", name: "Eternal Flame", text: "Fire is always in your shop." },
};
export const TREAT_ROUNDS = [2, 4, 6, 8];
