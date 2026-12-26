/* Opponents taken from teams people really fielded in the same round. */
import { FIGHTERS } from "./data.js";
import { opponent, strength } from "./bot.js";
import { hash, makeRng } from "./rng.js";
import { readName } from "./names.js";
import { TEAM } from "./run.js";

const whole = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
/** A stored team made safe to fight, or null. Stored teams come from other people's devices. */
export function readTeam(raw) {
  if (!Array.isArray(raw) || raw.length > TEAM) return null;
  const team = raw.filter(Boolean).map((u, i) => (
    FIGHTERS[u.id]?.tier > 0 && whole(u.lvl, 3) && whole(u.atk, 999) && whole(u.hp, 999)
      ? { uid: i + 1, id: u.id, lvl: u.lvl, atk: u.atk, hp: u.hp, perk: ["shield", "skull"].includes(u.perk) ? u.perk : null } : null));
  return team.length && team.every(Boolean) ? [...team, ...Array(TEAM - team.length).fill(null)] : null;
}
export const packTeam = (team) => team.filter(Boolean).map(({ id, lvl, atk, hp, perk }) => ({ id, lvl, atk, hp, perk: perk || null }));

/* `pool` is [{ key, name, team, own }]. The house opponent for this round sets how
   strong the fight should be; any past team close to that can stand in for it,
   other people's before your own. */
export function findOpponent({ seed, round, level, boss, pool, met = [] }) {
  const house = opponent(seed, round, level, boss);
  const want = strength(house.team);
  const fits = [];
  pool.forEach((p) => {
    const who = readName(p.name);
    const team = !met.includes(p.key) && readTeam(p.team);
    if (who && team && Math.abs(strength(team) / want - 1) <= 0.25) fits.push({ ...who, team, key: p.key, past: p.own ? "own" : "player", boss: Boolean(boss) });
  });
  const others = fits.filter((f) => f.past === "player");
  const from = others.length ? others : fits;
  return from.length ? makeRng(hash(`${seed}:past:${round}`)).pick(from) : house;
}
