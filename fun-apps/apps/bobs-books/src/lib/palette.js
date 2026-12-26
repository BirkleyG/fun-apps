const NEUTRAL = "#565d6b";
const INK = "#16161a";
const PAPER = "#f6f4ef";
const PARTNERS = ["#f5c22b", "#ff6a45", "#9fd6dc", "#f5a9bd", "#f6f4ef", "#16161a", "#2f6bff", "#0f8a6c"];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const lum = (hex) => {
  const [r, g, b] = rgb(hex).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
export const textOn = (bg) => (contrast(bg, "#ffffff") >= contrast(bg, INK) ? "#ffffff" : INK);
export const mix = (a, b, t) => {
  const [x, y] = [rgb(a), rgb(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
};
const apart = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));

export function hash(str) {
  let h = 2166136261;
  for (const c of String(str)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
}

export function genreColor(name, genres) {
  const c = genres?.find((g) => g.name === name)?.color;
  return /^#[0-9a-f]{6}$/i.test(c || "") ? c.toLowerCase() : NEUTRAL;
}

// Everything visual about a book follows from its genre colour and its id,
// so a book always looks like itself.
export function bookLook(book, genres) {
  const h = hash(book?.id || book?.title || "new");
  const genre = genreColor(book?.genre, genres);
  const shift = [0, 0.1, 0, 0.14][h % 4];
  const base = mix(genre, (h >>> 3) % 2 ? "#ffffff" : "#000000", shift);
  const far = PARTNERS.filter((c) => apart(c, base) > 150 && contrast(c, base) > 1.7);
  const accent = far[(h >>> 5) % far.length] || PAPER;
  const rest = far.filter((c) => c !== accent);
  const second = rest[(h >>> 9) % rest.length] || INK;
  return { h, base, on: textOn(base), accent, onAccent: textOn(accent), second, deep: mix(base, "#000000", 0.28), soft: mix(base, "#ffffff", 0.22) };
}
