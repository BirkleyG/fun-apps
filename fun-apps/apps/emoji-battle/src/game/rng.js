/** Small seeded generator (mulberry32). `state` can be saved and restored. */
export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (n) => Math.floor(next() * n),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    some(arr, k) {
      const c = [...arr];
      for (let i = c.length - 1; i > 0; i -= 1) { const j = Math.floor(next() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
      return c.slice(0, k);
    },
    get state() { return a; },
  };
}
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export const randomSeed = () => Math.floor(Math.random() * 4294967296);
