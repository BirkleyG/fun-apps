/* Everything you can own, and what happens when two of them collide.
   Fighters:  F(id, emoji, name, tier, attack, health, ability)
              tier 1-4 appear in the shop; tier 0 can only be made by smashing.
   Abilities: { on, t(level) -> text, f(ctx, me, level, event) }
              battle triggers: start, attack, hurt, kill, faint, friendFaint, ahead
              shop triggers:   buy, sell, end, begin, eat, fused                   */

const s = (n) => (n === 1 ? "" : "s");

// Reusable ability shapes
const startAll = (n) => ({ on: "start", t: (L) => `Battle start: deal ${n * L} damage to every enemy.`, f: (x, me, L) => x.group(() => x.enemies(me).forEach((u) => x.hit(me, u, n * L))) });
const startRand = (n) => ({ on: "start", t: (L) => `Battle start: deal ${n * L} damage to a random enemy.`, f: (x, me, L) => x.hit(me, x.rand(x.enemies(me)), n * L) });
const startPick = (n, words, pick) => ({ on: "start", t: (L) => `Battle start: deal ${n * L} damage to ${words}.`, f: (x, me, L) => x.hit(me, pick(x.enemies(me)), n * L) });
const startBuffAll = (a, h) => ({ on: "start", t: (L) => `Battle start: all friends gain +${a * L}/+${h * L}.`, f: (x, me, L) => x.group(() => x.friends(me).forEach((u) => x.buff(me, u, a * L, h * L))) });
const faintFeed = (k, a, h) => ({ on: "faint", t: (L) => `Knocked out: give ${k === 1 ? "a random friend" : `${k} random friends`} +${a * L}/+${h * L}.`, f: (x, me, L) => x.group(() => x.some(x.friends(me), k).forEach((u) => x.buff(me, u, a * L, h * L))) });
const faintAll = (a, h) => ({ on: "faint", t: (L) => `Knocked out: all friends gain +${a * L}/+${h * L}.`, f: (x, me, L) => x.group(() => x.friends(me).forEach((u) => x.buff(me, u, a * L, h * L))) });
const faintSummon = (id, a, h) => ({ on: "faint", t: (L) => `Knocked out: leaves behind a ${a * L}/${h * L} ${FIGHTERS[id].e}.`, f: (x, me, L) => x.summon(me, id, a * L, h * L) });
const faintBlast = (n) => ({ on: "faint", t: (L) => `Knocked out: deal ${n * L} damage to every enemy.`, f: (x, me, L) => x.group(() => x.enemies(me).forEach((u) => x.hit(me, u, n * L))) });
const splash = (n) => ({ on: "attack", t: (L) => `Attack: also deal ${n * L} damage to the enemy in second place.`, f: (x, me, L) => { const u = x.enemies(me)[1]; if (u) x.hit(me, u, n * L); } });
const grow = (on, words, a, h) => ({ on, t: (L) => `${words}: gain +${a * L}/+${h * L}.`, f: (x, me, L) => x.buff(me, me, a * L, h * L) });
const endSome = (k, a, h) => ({ on: "end", t: (L) => `Round end: give ${k === 1 ? "a random friend" : `${k} random friends`} +${a * L}/+${h * L} for good.`, f: (g, me, L) => g.some(g.friends(me), k).forEach((u) => g.buff(u, a * L, h * L)) });
const weaken = (n) => ({ on: "start", t: (L) => `Battle start: every enemy loses ${n * L} attack.`, f: (x, me, L) => x.group(() => x.enemies(me).forEach((u) => x.buff(me, u, -n * L, 0))) });
const freeze = (words, pick) => ({ on: "start", t: (L) => `Battle start: freeze ${words}. It misses its first ${L === 1 ? "attack" : `${L} attacks`}.`, f: (x, me, L) => x.freeze(me, pick(x, x.enemies(me)), L) });

const front = (us) => us[0];
const back = (us) => us[us.length - 1];
const top = (key) => (us) => us.reduce((a, b) => (b && (!a || b[key] > a[key]) ? b : a), null);
const low = (key) => (us) => us.reduce((a, b) => (b && (!a || b[key] < a[key]) ? b : a), null);

export const FIGHTERS = {};
const F = (id, e, name, tier, atk, hp, ab) => { FIGHTERS[id] = { id, e, name, tier, atk, hp, ab, kind: "fighter" }; };

/* ---- Tier 1 ---- */
F("egg", "🥚", "Egg", 1, 1, 3, faintSummon("chick", 2, 1));
F("snake", "🐍", "Snake", 1, 3, 1, startRand(1));
F("mouse", "🐭", "Mouse", 1, 2, 2, { on: "sell", t: (L) => `Sold: get ${L} extra coin${s(L)}.`, f: (g, me, L) => g.coin(L) });
F("dog", "🐶", "Good Boy", 1, 2, 3, grow("friendFaint", "A friend is knocked out", 2, 0));
F("frog", "🐸", "Frog", 1, 2, 2, { on: "buy", t: (L) => `Bought: give a random friend +${L}/+${L}.`, f: (g, me, L) => g.some(g.friends(me), 1).forEach((u) => g.buff(u, L, L)) });
F("baby", "👶", "Baby", 1, 1, 1, { on: "end", t: (L) => `Round end: grows up a bit. Gain +${L}/+${L} for good.`, f: (g, me, L) => g.buff(me, L, L) });
F("ghost", "👻", "Ghost", 1, 2, 1, faintFeed(1, 2, 1));
F("pig", "🐷", "Pig", 1, 2, 3, { on: "eat", t: (L) => `Fed an item: gain an extra +${L}/+${L} for good.`, f: (g, me, L) => g.buff(me, L, L) });

/* ---- Tier 2 ---- */
F("bee", "🐝", "Bee", 2, 4, 2, { on: "faint", t: (L) => `Knocked out: sting the front enemy for ${3 * L}.`, f: (x, me, L) => x.hit(me, x.enemies(me)[0], 3 * L) });
F("cat", "🐱", "Cat", 2, 3, 3, { on: "faint", t: (L) => `Nine lives: comes back once with ${2 * L} health.`, f: (x, me, L) => { if (!me.revived) x.summon(me, "cat", me.atk, 2 * L, { revived: true, lvl: L }); } });
F("turtle", "🐢", "Turtle", 2, 1, 5, { on: "start", t: (L) => `Battle start: shield ${L === 1 ? "the friend" : `${L} friends`} behind. A shield blocks one hit.`, f: (x, me, L) => x.behind(me, L).forEach((u) => x.shield(me, u)) });
F("robot", "🤖", "Robot", 2, 3, 3, { on: "fused", t: (L) => `You smash up something new: gain +${2 * L}/+${2 * L} for good.`, f: (g, me, L) => g.buff(me, 2 * L, 2 * L) });
F("octo", "🐙", "Octopus", 2, 2, 5, splash(2));
F("cow", "🐮", "Cow", 2, 2, 5, { on: "end", t: (L) => `Round end: milk for the friend in front. +0/+${2 * L} for good.`, f: (g, me, L) => { const u = g.ahead(me); if (u) g.buff(u, 0, 2 * L); } });

/* ---- Tier 3 ---- */
F("wizard", "🧙", "Wizard", 3, 2, 5, { on: "ahead", t: (L) => `The friend in front attacks: zap a random enemy for ${2 * L}.`, f: (x, me, L) => x.hit(me, x.rand(x.enemies(me)), 2 * L) });
F("shark", "🦈", "Shark", 3, 4, 4, grow("friendFaint", "A friend is knocked out", 2, 2));
F("monkey", "🐵", "Monkey", 3, 3, 4, { on: "end", t: (L) => `Round end: hype up your front fighter. +${2 * L}/+${L} for good.`, f: (g, me, L) => { const u = g.front(); if (u) g.buff(u, 2 * L, L); } });
F("snow", "⛄", "Snowman", 3, 3, 6, freeze("the front enemy", (x, us) => us[0]));
F("alien", "👽", "Alien", 3, 4, 4, { on: "start", t: (L) => `Battle start: the enemy with the most attack loses ${4 * L}.`, f: (x, me, L) => x.buff(me, top("atk")(x.enemies(me)), -4 * L, 0) });
F("clown", "🤡", "Clown", 3, 3, 5, { on: "start", t: (L) => `Battle start: throw pies at ${L + 1} random enemies, 2 damage each.`, f: (x, me, L) => x.some(x.enemies(me), L + 1).forEach((u) => x.hit(me, u, 2)) });

/* ---- Tier 4 ---- */
F("trex", "🦖", "T. Rex", 4, 8, 5, grow("kill", "Knocks someone out", 3, 2));
F("elephant", "🐘", "Elephant", 4, 4, 10, grow("hurt", "Gets hurt", 3, 0));
F("genie", "🧞", "Genie", 4, 5, 6, { on: "begin", t: (L) => `Shop opens: get ${L} extra coin${s(L)}.`, f: (g, me, L) => g.coin(L) });
F("panda", "🐼", "Panda", 4, 5, 8, endSome(2, 1, 2));

/* ---- Tier 0: only made by smashing ---- */
F("chick", "🐥", "Chick", 0, 2, 1, null);
F("fried", "🍳", "Fried Egg", 0, 3, 5, faintFeed(2, 2, 2));
F("chicken", "🐔", "Chicken", 0, 4, 6, { on: "faint", t: (L) => `Knocked out: lays two ${L}/${3 * L} eggs that hatch later.`, f: (x, me, L) => { x.summon(me, "egg", L, 3 * L); x.summon(me, "egg", L, 3 * L); } });
F("owl", "🦉", "Owl", 0, 5, 7, endSome(2, 2, 1));
F("eagle", "🦅", "Eagle", 0, 8, 5, startPick(7, "the enemy at the back", back));
F("duck", "🦆", "Duck", 0, 3, 5, grow("hurt", "Gets hurt", 2, 1));
F("penguin", "🐧", "Penguin", 0, 5, 8, freeze("a random enemy", (x, us) => x.rand(us)));
F("dragon", "🐲", "Dragon", 0, 4, 4, startAll(1));
F("croc", "🐊", "Crocodile", 0, 5, 4, startPick(3, "the weakest enemy", low("hp")));
F("hamster", "🐹", "Zap Hamster", 0, 5, 4, startRand(5));
F("bat", "🦇", "Bat", 0, 4, 5, { on: "attack", t: (L) => `Attack: drinks up +0/+${2 * L}.`, f: (x, me, L) => x.buff(me, me, 0, 2 * L) });
F("chef", "🧑‍🍳", "Tiny Chef", 0, 3, 5, { on: "end", t: (L) => `Round end: cooks for the friend in front. +${L}/+${2 * L} for good.`, f: (g, me, L) => { const u = g.ahead(me); if (u) g.buff(u, L, 2 * L); } });
F("wolf", "🐺", "Wolf", 0, 5, 6, grow("kill", "Knocks someone out", 3, 3));
F("hotdog", "🌭", "Hot Dog", 0, 4, 5, faintFeed(1, 4, 4));
F("prince", "🤴", "Frog Prince", 0, 6, 8, startBuffAll(2, 1));
F("zombie", "🧟", "Zombie", 0, 6, 8, { on: "faint", t: (L) => `Knocked out: gets back up once at half strength.`, f: (x, me, L) => { if (!me.revived) x.summon(me, "zombie", Math.max(1, Math.ceil(me.atk / 2)), Math.ceil(me.maxHp / 2), { revived: true, lvl: L }); } });
F("nerd", "🤓", "Nerd", 0, 5, 7, endSome(3, 1, 1));
F("hero", "🦸", "Superhero", 0, 5, 6, { on: "start", t: () => `Battle start: shield every friend.`, f: (x, me) => x.group(() => x.friends(me).forEach((u) => x.shield(me, u))) });
F("fairy", "🧚", "Fairy", 0, 4, 7, { on: "ahead", t: (L) => `The friend in front attacks: it gains +${L}/+${2 * L}.`, f: (x, me, L, ev) => x.buff(me, ev, L, 2 * L) });
F("devil", "😈", "Little Devil", 0, 4, 3, startPick(2, "the front enemy", front));
F("ninja", "🥷", "Ninja", 0, 6, 4, startPick(5, "the weakest enemy", low("hp")));
F("vampire", "🧛", "Vampire", 0, 6, 8, { on: "attack", t: (L) => `Attack: drinks up +${L}/+${3 * L}.`, f: (x, me, L) => x.buff(me, me, L, 3 * L) });
F("angel", "👼", "Angel", 0, 4, 7, { on: "friendFaint", t: (L) => `The first friend knocked out comes back with ${5 * L} health.`, f: (x, me, L, dead) => { if (me.used || dead.revived || dead.id === "chick") return; me.used = true; x.summon(dead, dead.id, dead.atk, 5 * L, { revived: true, lvl: dead.lvl }); } });
F("invader", "👾", "Glitch", 0, 5, 6, { on: "fused", t: (L) => `You smash up something new: gain +${3 * L}/+${3 * L} for good.`, f: (g, me, L) => g.buff(me, 3 * L, 3 * L) });
F("goblin", "👺", "Nightmare", 0, 7, 7, weaken(2));
F("pumpkin", "🎃", "Pumpkin", 0, 4, 4, faintBlast(2));
F("bacon", "🥓", "Bacon", 0, 4, 5, faintAll(2, 1));
F("boar", "🐗", "Boar", 0, 5, 5, grow("attack", "Attack", 1, 1));
F("unicorn", "🦄", "Unicorn", 0, 8, 10, startBuffAll(2, 3));
F("sunflower", "🌻", "Sunflower", 0, 3, 7, { on: "end", t: (L) => `Round end: all friends gain +0/+${L} for good.`, f: (g, me, L) => g.friends(me).forEach((u) => g.buff(u, 0, L)) });
F("scorpion", "🦂", "Scorpion", 0, 5, 5, { on: "passive", t: () => `Toxic: anything it hits in a clash is knocked out.` });
F("lion", "🦁", "Lion", 0, 7, 8, startBuffAll(3, 0));
F("tiger", "🐯", "Tiger", 0, 5, 5, splash(4));
F("sauropod", "🦕", "Long Neck", 0, 4, 10, grow("hurt", "Gets hurt", 2, 0));
F("volcano", "🌋", "Volcano Turtle", 0, 3, 9, { on: "hurt", t: (L) => `Gets hurt: erupts for ${L} damage to every enemy.`, f: (x, me, L) => x.group(() => x.enemies(me).forEach((u) => x.hit(me, u, L))) });
F("whale", "🐳", "Whale", 0, 3, 12, { on: "start", t: (L) => `Battle start: sprays the friend behind. +0/+${4 * L}.`, f: (x, me, L) => x.behind(me, 1).forEach((u) => x.buff(me, u, 0, 4 * L)) });
F("rocket", "🚀", "Rocket", 0, 8, 3, startPick(6, "the front enemy", front));
F("squid", "🦑", "Giant Squid", 0, 5, 7, splash(5));
F("sushi", "🍣", "Sushi", 0, 4, 6, { on: "faint", t: () => `Knocked out: shield every friend.`, f: (x, me) => x.group(() => x.friends(me).forEach((u) => x.shield(me, u))) });
F("ufo", "🛸", "UFO", 0, 7, 9, { on: "start", t: (L) => `Battle start: beam the healthiest enemy for ${7 * L}.`, f: (x, me, L) => x.hit(me, top("hp")(x.enemies(me)), 7 * L) });
F("burger", "🍔", "Burger", 0, 5, 7, faintFeed(2, 3, 4));
F("moonface", "🌝", "Cow Over Moon", 0, 5, 9, grow("friendFaint", "A friend is knocked out", 2, 3));
F("crystal", "🔮", "Crystal Ball", 0, 5, 8, { on: "start", t: (L) => `Battle start: freeze ${L + 1} random enemies for one attack.`, f: (x, me, L) => x.some(x.enemies(me), L + 1).forEach((u) => x.freeze(me, u, 1)) });
F("sharknado", "🌪️", "Sharknado", 0, 8, 8, startAll(3));
F("melt", "🫠", "Puddle", 0, 2, 15, { on: "hurt", t: (L) => `Gets hurt: the front enemy slips and loses ${2 * L} attack.`, f: (x, me, L) => x.buff(me, x.enemies(me)[0], -2 * L, 0) });
F("gorilla", "🦍", "Gorilla", 0, 9, 11, grow("attack", "Attack", 2, 2));
F("astro", "🧑‍🚀", "Space Chimp", 0, 8, 8, startPick(8, "the enemy at the back", back));
F("mindblown", "🤯", "Mind Blown", 0, 7, 8, weaken(3));
F("party", "🥳", "Party Clown", 0, 6, 8, faintAll(3, 3));
F("comet", "☄️", "Extinction", 0, 14, 5, startAll(4));
F("mammoth", "🦣", "Mammoth", 0, 8, 16, faintAll(3, 3));
/* Legendary: made from things you already made */
F("elder", "🐉", "Elder Dragon", 0, 12, 12, startAll(4));
F("poop", "💩", "Regret", 0, 11, 12, weaken(3));
F("world", "🌍", "The Whole World", 0, 10, 22, grow("hurt", "Gets hurt", 4, 0));
F("ogre", "👹", "Ogre", 0, 14, 16, grow("kill", "Knocks someone out", 5, 5));
F("yinyang", "☯️", "Balance", 0, 11, 13, startBuffAll(4, 4));

export const LEGENDARY = ["elder", "poop", "world", "ogre", "yinyang"];

/* Items: fed to a fighter for a boost, unless the pair is a recipe. */
export const ITEMS = {};
const I = (id, e, name, tier, cost, text, fx) => { ITEMS[id] = { id, e, name, tier, cost, text, ...fx, kind: "item" }; };
I("fire", "🔥", "Fire", 1, 2, "+2 attack for good.", { atk: 2, hp: 0 });
I("drop", "💧", "Water", 1, 2, "+3 health for good.", { atk: 0, hp: 3 });
I("sprout", "🌱", "Sprout", 1, 2, "+1/+2 for good.", { atk: 1, hp: 2 });
I("bolt", "⚡", "Bolt", 2, 2, "Holds it: zap a random enemy for 4 at battle start.", { perk: "bolt" });
I("moon", "🌙", "Moon", 2, 2, "Holds it: leaves a 3/3 👻 when knocked out.", { perk: "moon" });
I("shield", "🛡️", "Shield", 2, 2, "Holds it: blocks the first hit each battle.", { perk: "shield" });
I("heart", "❤️", "Heart", 3, 2, "+2/+3 for good.", { atk: 2, hp: 3 });
I("crown", "👑", "Crown", 3, 3, "+4/+3 for good.", { atk: 4, hp: 3 });
I("sun", "☀️", "Sun", 3, 3, "Your whole team gets +1/+1 for good.", { all: [1, 1] });
I("skull", "💀", "Skull", 4, 3, "Holds it: anything it hits in a clash is knocked out.", { perk: "skull" });
I("brain", "🧠", "Brain", 4, 4, "Goes up a level.", { level: 1 });

export const THINGS = { ...FIGHTERS, ...ITEMS };

const R = [
  ["egg", "fire", "fried"], ["egg", "drop", "duck"], ["egg", "sun", "chicken"], ["egg", "sprout", "chicken"], ["egg", "brain", "owl"], ["egg", "moon", "owl"], ["egg", "crown", "eagle"], ["egg", "snow", "penguin"], ["egg", "trex", "sauropod"],
  ["snake", "fire", "dragon"], ["snake", "drop", "croc"], ["dragon", "crown", "elder"],
  ["mouse", "fire", "chef"], ["mouse", "bolt", "hamster"], ["mouse", "moon", "bat"], ["bat", "baby", "vampire"],
  ["dog", "fire", "hotdog"], ["dog", "moon", "wolf"],
  ["frog", "crown", "prince"], ["frog", "heart", "prince"],
  ["baby", "fire", "devil"], ["baby", "shield", "ninja"], ["baby", "bolt", "hero"], ["baby", "wizard", "fairy"], ["baby", "skull", "zombie"], ["baby", "brain", "nerd"],
  ["ghost", "fire", "pumpkin"], ["ghost", "heart", "angel"], ["ghost", "robot", "invader"], ["ghost", "clown", "goblin"],
  ["pig", "fire", "bacon"], ["pig", "sprout", "boar"],
  ["bee", "sprout", "sunflower"], ["bee", "sun", "sunflower"], ["bee", "skull", "scorpion"], ["bee", "snake", "scorpion"],
  ["cat", "fire", "tiger"], ["cat", "crown", "lion"], ["cat", "sun", "lion"],
  ["turtle", "sprout", "sauropod"], ["turtle", "fire", "volcano"], ["turtle", "drop", "whale"],
  ["robot", "bolt", "rocket"], ["robot", "fire", "rocket"], ["robot", "brain", "invader"],
  ["octo", "bolt", "squid"], ["octo", "fire", "sushi"],
  ["cow", "fire", "burger"], ["cow", "moon", "moonface"], ["cow", "alien", "ufo"], ["robot", "alien", "ufo"],
  ["wizard", "moon", "crystal"], ["wizard", "brain", "crystal"],
  ["shark", "bolt", "sharknado"],
  ["snow", "fire", "melt"], ["snow", "sun", "melt"], ["snow", "elephant", "mammoth"],
  ["monkey", "crown", "gorilla"], ["monkey", "brain", "astro"], ["monkey", "rocket", "astro"],
  ["alien", "brain", "mindblown"], ["clown", "heart", "party"], ["clown", "skull", "goblin"],
  ["trex", "fire", "comet"], ["genie", "heart", "unicorn"], ["genie", "sun", "unicorn"],
  ["burger", "hotdog", "poop"], ["burger", "bacon", "poop"], ["volcano", "whale", "world"], ["volcano", "duck", "world"], ["wolf", "vampire", "ogre"], ["wolf", "zombie", "ogre"], ["angel", "devil", "yinyang"],
];
const key = (a, b) => (a < b ? `${a}+${b}` : `${b}+${a}`);
const TABLE = new Map(R.map(([a, b, out]) => [key(a, b), out]));

export const RECIPES = R.map(([a, b, out]) => ({ a, b, out, key: key(a, b) }));
export const recipeKey = key;
/** What two different things make when smashed, or null. */
export const react = (a, b) => (a === b ? null : TABLE.get(key(a, b)) || null);
export const FUSIONS = [...new Set(R.map((r) => r[2]))];

export const MAX_LEVEL = 3;
export const TIER_ROUND = [0, 1, 3, 5, 7];
export const tierAt = (round) => TIER_ROUND.reduce((t, r, i) => (i && round >= r ? i : t), 1);
export const describe = (id, lvl = 1) => { const d = THINGS[id]; return d.kind === "item" ? d.text : d.ab ? d.ab.t(lvl) : "Small but willing."; };
