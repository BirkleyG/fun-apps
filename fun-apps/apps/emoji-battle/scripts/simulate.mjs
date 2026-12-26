// Balance check: node scripts/simulate.mjs [runs]
// Plays whole runs with the bot as the player and reports how they go.
import { FIGHTERS, FUSIONS } from "../src/game/data.js";
import { fight } from "../src/game/battle.js";
import { newRun, openShop, closeShop } from "../src/game/run.js";
import { botShop, opponent, LEVELS } from "../src/game/bot.js";
import { makeRng } from "../src/game/rng.js";

const N = Number(process.argv[2]) || 200;
const GOAL = 7;
for (const level of Object.keys(LEVELS)) {
  let crowns = 0, rounds = 0, draws = 0, fights = 0, fused = 0, longest = 0, evs = 0;
  const byRound = {}, unit = {};
  for (let i = 0; i < N; i += 1) {
    const rng = makeRng(i + 1);
    let run = newRun(1000 + i * 7919), wins = 0, hearts = LEVELS[level].hearts;
    while (wins < GOAL && hearts > 0) {
      run = closeShop(botShop(run, rng, 1));
      const r = run.round;
      const foe = opponent(run.seed, r, level, wins === GOAL - 1);
      const f = fight(run.team, foe.team, run.seed + r);
      fights += 1; evs += f.events.length; longest = Math.max(longest, f.events.length);
      byRound[r] ||= [0, 0]; byRound[r][1] += 1;
      if (f.winner === 0) { wins += 1; byRound[r][0] += 1; } else if (f.winner === 1) hearts -= 1; else draws += 1;
      [[run.team, 0], [foe.team, 1]].forEach(([t, s]) => t.forEach((u) => { if (!u) return; unit[u.id] ||= [0, 0]; unit[u.id][1] += 1; if (f.winner === s) unit[u.id][0] += 1; }));
      if (wins < GOAL && hearts > 0) run = openShop(run);
    }
    rounds += run.round; fused += run.made.length; if (wins === GOAL) crowns += 1;
  }
  console.log(`\n${level}: crown ${(100 * crowns / N).toFixed(0)}%  rounds ${(rounds / N).toFixed(1)}  draws ${(100 * draws / fights).toFixed(0)}%  fusions/run ${(fused / N).toFixed(1)}  events avg ${(evs / fights).toFixed(0)} max ${longest}`);
  console.log("win% by round", Object.entries(byRound).map(([r, [w, n]]) => `${r}:${Math.round(100 * w / n)}`).join(" "));
  const rank = Object.entries(unit).filter(([, v]) => v[1] > N / 10).map(([id, [w, n]]) => [FIGHTERS[id].e, Math.round(100 * w / n), n]).sort((a, b) => b[1] - a[1]);
  console.log("strong", rank.slice(0, 14).map((r) => r.join(" ")).join("  "));
  console.log("weak  ", rank.slice(-14).map((r) => r.join(" ")).join("  "));
  console.log("never seen", FUSIONS.filter((id) => !unit[id]).map((id) => FIGHTERS[id].e).join(" "));
}
