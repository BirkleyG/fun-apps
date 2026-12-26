/* Opponents play the same shop you do, with a simple but honest eye for a deal. */
import { FIGHTERS, ITEMS } from "./data.js";
import { makeRng, hash } from "./rng.js";
import * as R from "./run.js";

const power = (u) => u.atk * 1.1 + u.hp + 2 * 1.8 ** (FIGHTERS[u.id].tier - 1) * (1 + u.lvl) + (u.perk ? 3 + u.atk * 0.2 : 0);
const total = (run) => run.team.reduce((n, u) => n + (u ? power(u) : 0), 0);

function options(run) {
  const out = [];
  const full = run.team.every(Boolean);
  run.shop.forEach((o, i) => {
    if (!o || run.coins < R.costOf(o.id)) return;
    run.team.forEach((u, slot) => {
      if (!u && ITEMS[o.id]) return;
      const res = R.outcome(o.id, 1, u);
      if (u && !res) {
        if (full) { const sold = R.sell(run, slot); out.push(R.buy(sold, i, slot)); }
        return;
      }
      out.push(R.buy(run, i, slot));
    });
  });
  for (let a = 0; a < R.TEAM; a += 1) for (let b = 0; b < R.TEAM; b += 1) {
    const [ua, ub] = [run.team[a], run.team[b]];
    if (a !== b && ua && ub && ["fuse", "level"].includes(R.outcome(ua.id, ua.lvl, ub)?.t)) out.push(R.move(run, a, b));
  }
  return out.filter(Boolean);
}

export function botShop(run, rng, sloppy = 0) {
  let cur = run;
  for (let guard = 0; guard < 40; guard += 1) {
    const now = total(cur);
    let best = null;
    let bestScore = 0.6;
    options(cur).forEach((n) => {
      const score = (total(n) - now) / Math.max(1, cur.coins - n.coins) + rng.next() * sloppy;
      if (score > bestScore) { best = n; bestScore = score; }
    });
    if (best) cur = best;
    else if (cur.coins >= 1) cur = R.reroll(cur);
    else break;
  }
  return arrange(cur);
}

// Sturdy fighters lead; helpers and hangers-on stay behind them.
const SUPPORT = ["grow", "team"];
function arrange(run) {
  const score = (u) => u.hp + u.atk * 0.5 - (SUPPORT.includes(FIGHTERS[u.id].fams[0]) ? 2 * FIGHTERS[u.id].tier : 0);
  const team = run.team.filter(Boolean).sort((a, b) => score(b) - score(a));
  return { ...run, team: [...team, ...Array(R.TEAM - team.length).fill(null)] };
}

export const LEVELS = {
  chill: { name: "Chill", e: "🧊", budget: 8.5, sloppy: 3, hearts: 4 },
  normal: { name: "Normal", e: "🙂", budget: 10, sloppy: 2, hearts: 4 },
  spicy: { name: "Spicy", e: "🌶️", budget: 12, sloppy: 0.5, hearts: 3 },
};

const PEOPLE = [
  ["👵", "Grandma"], ["💅", "Your Ex"], ["🪨", "A Literal Rock"], ["💬", "The Group Chat"], ["🧑‍💼", "Kevin from Accounting"],
  ["🛒", "Wobbly Cart"], ["📎", "Helpful Paperclip"], ["🦝", "Trash Panda"], ["🧦", "The Missing Sock"], ["🥔", "Just a Potato"],
  ["🚦", "Every Red Light"], ["🐌", "Slow Wi-Fi"], ["🧻", "The Last Square"], ["🪴", "Dying Houseplant"], ["🎷", "Upstairs Neighbour"],
  ["📱", "The Algorithm"], ["🥑", "Unripe Avocado"], ["🦷", "The Dentist"], ["⏰", "Monday Morning"], ["🧇", "Breakfast Dave"],
];
const BOSSES = [["🌚", "The Moon"], ["🦠", "Something Going Around"], ["🧑‍⚖️", "The HOA"], ["🎩", "Your Landlord"]];

/** The opponent for a round, built by shopping its way there from round one. */
export function opponent(seed, round, level, boss) {
  const s = hash(`${seed}:${round}:${level}`);
  const rng = makeRng(s);
  const { budget, sloppy } = LEVELS[level];
  let run = R.newRun(s, { budget: Math.min(Math.floor(budget), 10) });
  for (let r = 1; ; r += 1) {
    // Nobody opens with more than you; a half coin means an extra one every other round.
    if (r >= 2) run = { ...run, budget: Math.floor(budget + (r % 2 ? 0.5 : 0)) + (boss ? 1 : 0) };
    run = botShop(run, rng, sloppy);
    run = R.closeShop(run);
    if (r >= round) break;
    run = R.openShop(run);
  }
  const [e, name] = rng.pick(boss ? BOSSES : PEOPLE);
  return { e, name, boss: Boolean(boss), team: run.team };
}
