import { HISTORICAL } from "../data/historical";

/* The past, as a series of moments you can step through. Each shows the states that existed that year. */

const bound = (s) => (/BC/i.test(s) ? -1 : 1) * Number(s.match(/\d+/)[0]);
const span = (h) => h.years.split("–").map(bound);
export const MOMENTS = [117, 1000, 1750, 1910, 1930, 1940, 1950, 1962, 1974, 1985, 2004];
export const START = MOMENTS.indexOf(1974);

const at = MOMENTS.map((year) => {
  const all = HISTORICAL.filter((h) => { const [a, b] = span(h); return a <= year && year <= b; });
  // Where one state had already absorbed another (Prussia inside the German Empire), show the newer one.
  return all.filter((h) => h.part || !all.some((o) => o !== h && !o.part && span(o)[0] > span(h)[0] && h.applies.every((id) => o.applies.includes(id))));
});
export const statesAt = (moment) => at[moment];

/** The moment to show for a state: stay where we are if it existed then, otherwise the latest one that has it. */
export function momentFor(id, now = START) {
  if (at[now]?.some((h) => h.id === id)) return now;
  return Math.max(0, at.findLastIndex((list) => list.some((h) => h.id === id)));
}

/** Everything a piece of land has been, newest first. */
export const historyOf = (countryId) =>
  HISTORICAL.filter((h) => h.applies.includes(countryId)).sort((a, b) => span(b)[1] - span(a)[1]);
