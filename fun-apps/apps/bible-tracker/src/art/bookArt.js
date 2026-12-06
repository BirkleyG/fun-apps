// Procedural watercolor artwork for every book of the Bible.
//
// Each piece is an SVG built from a seed (the book's name): bleeding pigment washes,
// hand-painted vines with leaves and blossoms, and the book's emblem in ink and wash.
// Output is a data: URI, so the browser rasterizes it once and reuses it everywhere
// (<img> tags are far cheaper than live SVG filters in the DOM).
//
// Shared with the Fun Apps admin page (apps/launcher) for previews.
import { BOOK_THEMES, GENRE_PALETTES } from "./bookThemes.js";
import { BIBLE_BOOKS } from "../data/books.js";

// ── tiny utils ──────────────────────────────────────────────────────────────
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hex2rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgb2hex = (r, g, b) => "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
export function mix(a, b, t) { const x = hex2rgb(a), y = hex2rgb(b); return rgb2hex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); }
function shiftHue(hex, deg) {
  let [r, g, b] = hex2rgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b); let h = 0, s = 0; const l = (max + min) / 2;
  if (max !== min) { const d = max - min; s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
  h = (h + deg / 360 + 1) % 1;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => { t = (t + 1) % 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; };
  return s === 0 ? rgb2hex(l * 255, l * 255, l * 255) : rgb2hex(f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255);
}
const f1 = (n) => Math.round(n * 10) / 10;

const PAPER = { light: "#F7F3E6", dark: "#172019" };
const GREENS = { light: ["#5E8C55", "#7FA56B", "#3F6B47", "#9DBB7E"], dark: ["#6FA06A", "#8DB97C", "#4E8458", "#A9C88E"] };

/** The palette used for a book (genre base, gently hue-shifted per book so neighbors differ). */
export function bookPalette(name) {
  const b = BIBLE_BOOKS.find((x) => x.name === name);
  const base = GENRE_PALETTES[b?.category] || GENRE_PALETTES.gospels;
  const r = rng(hashStr(name + "#pal"));
  const shift = (r() - 0.5) * 28;
  return base.map((c) => shiftHue(c, shift));
}
export const bookTheme = (name) => BOOK_THEMES[name] || { motif: "book", epithet: "" };

// ── emblem drawings, in a 100×100 box: f = washed (filled) shapes, s = ink strokes ──
function starPath(cx, cy, R, r, n) { let d = ""; for (let i = 0; i < n * 2; i++) { const a = (Math.PI * i) / n - Math.PI / 2, rad = i % 2 ? r : R; d += `${i ? "L" : "M"}${f1(cx + Math.cos(a) * rad)} ${f1(cy + Math.sin(a) * rad)}`; } return d + "Z"; }
const circ = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const leaf = (x, y, len, ang, w = 0.38) => { const a = (ang * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), ex = x + c * len, ey = y + s * len, nx = -s * len * w, ny = c * len * w, mx = x + c * len * 0.5, my = y + s * len * 0.5; return `M${f1(x)} ${f1(y)}Q${f1(mx + nx)} ${f1(my + ny)} ${f1(ex)} ${f1(ey)}Q${f1(mx - nx)} ${f1(my - ny)} ${f1(x)} ${f1(y)}Z`; };

const MOTIFS = {
  tree: { f: [circ(50, 38, 22), circ(33, 47, 14), circ(67, 47, 14)], s: ["M50 92C49 75 50 62 50 50M50 70C44 64 38 62 32 58M50 64C56 58 62 56 70 53M42 92C46 88 54 88 58 92"] },
  waves: { f: ["M6 62Q18 50 30 62T54 62T78 62T102 62L102 92L6 92Z"], s: ["M6 34Q18 22 30 34T54 34T78 34T102 34", "M6 48Q18 36 30 48T54 48T78 48T102 48", "M6 62Q18 50 30 62T54 62T78 62T102 62", "M6 76Q18 64 30 76T54 76T78 76T102 76"] },
  flame: { f: ["M50 90C30 82 28 62 40 48C42 58 48 60 50 56C46 40 54 26 62 14C62 32 78 44 74 66C72 80 62 88 50 90Z"], s: ["M50 90C30 82 28 62 40 48C42 58 48 60 50 56C46 40 54 26 62 14C62 32 78 44 74 66C72 80 62 88 50 90Z", "M50 86C42 80 42 70 50 62C56 70 58 80 50 86Z"] },
  tent: { f: ["M14 82L50 22L86 82Z"], s: ["M14 82L50 22L86 82Z", "M50 22L50 82M40 82L50 60L60 82M6 82L94 82M50 22L44 12M50 22L58 13"] },
  tablets: { f: ["M18 86L18 36Q18 20 33 20Q48 20 48 36L48 86Z", "M52 86L52 36Q52 20 67 20Q82 20 82 36L82 86Z"], s: ["M18 86L18 36Q18 20 33 20Q48 20 48 36L48 86Z", "M52 86L52 36Q52 20 67 20Q82 20 82 36L82 86Z", "M25 42L41 42M25 52L41 52M25 62L41 62M25 72L38 72M59 42L75 42M59 52L75 52M59 62L75 62M59 72L72 72"] },
  walls: { f: ["M10 86L10 40L90 40L90 86Z"], s: ["M10 86L10 32L20 32L20 40L30 40L30 32L40 32L40 40L50 40L50 32L60 32L60 40L70 40L70 32L80 32L80 40L90 40L90 32L90 86Z", "M42 86L42 66Q50 56 58 66L58 86M10 58L90 58M24 48L24 52M76 48L76 52"] },
  sword: { f: ["M50 10L56 22L56 66L44 66L44 22Z"], s: ["M50 10L56 22L56 66L44 66L44 22Z", "M32 66L68 66M50 66L50 84M50 22L50 60", circ(50, 88, 5)] },
  wheat: { f: [0, 1, 2, 3, 4, 5].flatMap((i) => [leaf(50, 22 + i * 8, 15, -130 + i * 2), leaf(50, 22 + i * 8, 15, -50 - i * 2)]), s: ["M50 94C50 72 50 44 50 12M50 70C40 64 32 66 26 58M50 76C60 70 68 72 74 64"] },
  harp: { f: ["M28 88L28 20C48 14 70 30 78 52C82 66 76 80 70 88Z"], s: ["M28 88L28 20C48 14 70 30 78 52C82 66 76 80 70 88Z", "M36 86L36 20M44 86L44 22M52 86L52 26M60 86L60 33M68 86L68 42"] },
  crown: { f: ["M18 74L14 34L32 52L50 22L68 52L86 34L82 74Z"], s: ["M18 74L14 34L32 52L50 22L68 52L86 34L82 74Z", "M16 84L84 84M18 74L82 74", circ(14, 31, 3.5), circ(50, 19, 3.5), circ(86, 31, 3.5), circ(50, 62, 4)] },
  temple: { f: ["M14 40L50 16L86 40Z", "M20 44L80 44L80 80L20 80Z"], s: ["M14 40L50 16L86 40Z", "M20 40L80 40M26 44L26 80M38 44L38 80M62 44L62 80M74 44L74 80M10 86L90 86M16 80L84 80", circ(50, 30, 4)] },
  wheel: { f: [circ(50, 50, 36)], s: [circ(50, 50, 36), circ(50, 50, 28), circ(50, 50, 7), "M50 22L50 43M50 57L50 78M22 50L43 50M57 50L78 50M30 30L45 45M55 55L70 70M70 30L55 45M45 55L30 70"] },
  scroll: { f: ["M26 22L74 22L74 78L26 78Z"], s: ["M26 22L74 22L74 78L26 78Z", "M26 22C18 22 18 34 26 34M74 78C82 78 82 66 74 66M20 22L32 22M68 78L80 78M34 38L66 38M34 47L66 47M34 56L60 56M34 65L63 65"] },
  lamp: { f: ["M18 62C26 74 64 76 76 62L88 56L76 54C68 48 30 48 18 62Z", "M88 52C84 42 90 34 92 26C97 36 97 46 90 52Z"], s: ["M18 62C26 74 64 76 76 62L88 56L76 54C68 48 30 48 18 62Z", "M88 52C84 42 90 34 92 26C97 36 97 46 90 52Z", "M18 62C10 60 8 52 14 48M42 72L38 88M58 72L62 88M30 88L70 88"] },
  book: { f: ["M50 30C40 22 22 22 12 26L12 78C22 74 40 74 50 82C60 74 78 74 88 78L88 26C78 22 60 22 50 30Z"], s: ["M50 30C40 22 22 22 12 26L12 78C22 74 40 74 50 82C60 74 78 74 88 78L88 26C78 22 60 22 50 30Z", "M50 30L50 82M20 38C28 35 36 35 42 38M20 48C28 45 36 45 42 48M58 38C64 35 72 35 80 38M58 48C64 45 72 45 80 48"] },
  cloud: { f: ["M24 62C12 62 12 44 26 44C26 30 44 26 50 36C56 24 78 28 76 44C90 44 90 62 76 62Z"], s: ["M24 62C12 62 12 44 26 44C26 30 44 26 50 36C56 24 78 28 76 44C90 44 90 62 76 62Z", "M28 74C38 70 48 78 58 74C66 71 72 74 78 72M36 86C46 82 56 90 66 86"] },
  olive: { f: [leaf(30, 70, 18, -60), leaf(40, 62, 20, 20), leaf(52, 52, 20, -80), leaf(62, 43, 18, 10), leaf(72, 34, 16, -70), circ(46, 72, 4.5), circ(66, 56, 4.5), circ(80, 40, 4)], s: ["M12 84C34 66 60 44 90 18"] },
  hourglass: { f: ["M38 22L62 22C62 34 50 42 50 50C50 42 38 34 38 22Z", "M36 86L64 86C62 76 54 70 50 66C46 70 38 76 36 86Z"], s: ["M28 14L72 14M28 86L72 86M34 14C34 36 50 42 50 50C50 58 34 64 34 86M66 14C66 36 50 42 50 50C50 58 66 64 66 86M50 52L50 64"] },
  lily: { f: ["M50 70C36 56 34 34 50 18C66 34 64 56 50 70Z", "M50 70C30 66 18 50 20 34C36 40 46 54 50 70Z", "M50 70C70 66 82 50 80 34C64 40 54 54 50 70Z"], s: ["M50 70C36 56 34 34 50 18C66 34 64 56 50 70Z", "M50 70C30 66 18 50 20 34C36 40 46 54 50 70Z", "M50 70C70 66 82 50 80 34C64 40 54 54 50 70Z", "M50 70C50 80 48 88 46 96M48 84C40 80 34 82 30 86"] },
  branch: { f: [circ(36, 58, 7), circ(58, 40, 8), circ(76, 26, 6), leaf(46, 50, 14, 60), leaf(66, 34, 12, -100)], s: ["M10 88C30 72 50 52 86 18M36 58m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M58 40m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"] },
  rain: { f: [[24, 24], [50, 18], [76, 26], [36, 50], [64, 46], [22, 74], [50, 72], [78, 70]].map(([x, y]) => `M${x} ${y}C${x - 6} ${y + 10} ${x - 6} ${y + 16} ${x} ${y + 16}C${x + 6} ${y + 16} ${x + 6} ${y + 10} ${x} ${y}Z`), s: [] },
  lion: { f: [circ(50, 52, 34)], s: ["M50 18C58 22 66 18 72 26C80 28 82 38 84 44C88 50 84 60 84 64C82 72 74 76 70 82C62 86 56 82 50 88C44 82 38 86 30 82C26 76 18 72 16 64C16 60 12 50 16 44C18 38 20 28 28 26C34 18 42 22 50 18Z", circ(50, 54, 20), "M42 50L44 50M56 50L58 50M46 60L50 64L54 60M50 64L50 68M44 70C48 72 52 72 56 70"] },
  heart: { f: ["M50 84C20 64 12 46 22 32C32 20 46 24 50 36C54 24 68 20 78 32C88 46 80 64 50 84Z"], s: ["M50 84C20 64 12 46 22 32C32 20 46 24 50 36C54 24 68 20 78 32C88 46 80 64 50 84Z"] },
  mountain: { f: ["M6 84L36 34L50 54L64 30L94 84Z", circ(78, 22, 8)], s: ["M6 84L36 34L50 54L64 30L94 84Z", "M28 46L36 34L44 46L38 44L34 48ZM56 42L64 30L72 42L66 40L62 44Z"] },
  fish: { f: ["M12 50C28 30 62 30 76 50C62 70 28 70 12 50Z", "M76 50L92 36L92 64Z"], s: ["M12 50C28 30 62 30 76 50C62 70 28 70 12 50Z", "M76 50L92 36L92 64Z", circ(28, 47, 2.5), "M40 38C44 46 44 54 40 62M52 37C56 45 56 55 52 63"] },
  sun: { f: [circ(50, 50, 18)], s: [circ(50, 50, 18), Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return `M${f1(50 + Math.cos(a) * 26)} ${f1(50 + Math.sin(a) * 26)}L${f1(50 + Math.cos(a) * (i % 2 ? 34 : 40))} ${f1(50 + Math.sin(a) * (i % 2 ? 34 : 40))}`; }).join("")] },
  bird: { f: ["M14 56C30 48 40 52 50 58C60 42 74 34 90 32C80 42 74 52 66 60C60 68 48 72 36 68C28 66 20 62 14 56Z"], s: ["M14 56C30 48 40 52 50 58C60 42 74 34 90 32C80 42 74 52 66 60C60 68 48 72 36 68C28 66 20 62 14 56Z", "M50 58C46 46 40 38 30 32M14 56L6 52M14 56L8 60", leaf(6, 54, 8, 200)] },
  jar: { f: ["M40 22C40 28 36 30 30 38C22 50 24 72 34 82C42 88 58 88 66 82C76 72 78 50 70 38C64 30 60 28 60 22Z"], s: ["M36 16L64 16M40 16L40 22C40 28 36 30 30 38C22 50 24 72 34 82C42 88 58 88 66 82C76 72 78 50 70 38C64 30 60 28 60 22L60 16M30 46C22 44 20 56 28 58M70 46C78 44 80 56 72 58M32 60L68 60"] },
  grapes: { f: [[40, 40], [52, 40], [64, 40], [46, 51], [58, 51], [70, 51], [52, 62], [64, 62], [58, 73]].map(([x, y]) => circ(x - 4, y + 4, 6.5)).concat([leaf(48, 26, 22, -150, 0.5)]), s: ["M54 30C56 22 62 16 70 14"] },
  shield: { f: ["M50 12L84 24C84 56 72 76 50 90C28 76 16 56 16 24Z"], s: ["M50 12L84 24C84 56 72 76 50 90C28 76 16 56 16 24Z", "M50 22L50 80M30 42L70 42"] },
  trumpet: { f: ["M74 28C84 34 88 44 88 52C88 60 84 70 74 76Z"], s: ["M10 48L10 56L26 56L74 76L74 28L26 48Z", "M74 28C84 34 88 44 88 52C88 60 84 70 74 76M26 48L26 56M40 50C44 46 48 46 52 50"] },
  anchor: { f: [circ(50, 20, 7)], s: [circ(50, 20, 7), "M50 27L50 86M34 38L66 38M18 62C20 78 36 88 50 86C64 88 80 78 82 62M12 68L18 58L27 64M88 68L82 58L73 64"] },
  star: { f: [starPath(50, 50, 38, 15, 8)], s: [starPath(50, 50, 38, 15, 8), circ(50, 50, 6)] },
};

// ── shapes ──────────────────────────────────────────────────────────────────
function blobPath(r, cx, cy, rad, n = 9) {
  const pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k = rad * (0.72 + r() * 0.45); return [cx + Math.cos(a) * k, cy + Math.sin(a) * k * (0.65 + r() * 0.3)]; });
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d + "Z";
}
const bez = (p, t) => { const u = 1 - t; return [0, 1].map((k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]); };

function vine(r, pts, greens, accent, scale, mode) {
  const [a, b, c, d] = pts;
  let out = `<path d="M${f1(a[0])} ${f1(a[1])}C${f1(b[0])} ${f1(b[1])} ${f1(c[0])} ${f1(c[1])} ${f1(d[0])} ${f1(d[1])}" fill="none" stroke="${greens[2]}" stroke-width="${f1(3 * scale)}" stroke-linecap="round" opacity="0.85"/>`;
  let side = 1;
  for (let t = 0.03; t < 0.98; t += 0.04 + r() * 0.04) {
    const p = bez(pts, t), q = bez(pts, Math.min(1, t + 0.01));
    const ang = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
    const len = (22 + r() * 20) * scale * (1 - t * 0.3);
    const g = greens[Math.floor(r() * greens.length)];
    const la = ang + side * (40 + r() * 30), lr = (la * Math.PI) / 180;
    out += `<path d="${leaf(p[0], p[1], len, la, 0.42)}" fill="${g}" fill-opacity="${f1(0.55 + r() * 0.3)}"/>`;
    out += `<path d="M${f1(p[0])} ${f1(p[1])}L${f1(p[0] + Math.cos(lr) * len * 0.85)} ${f1(p[1] + Math.sin(lr) * len * 0.85)}" stroke="${greens[2]}" stroke-width="${f1(0.9 * scale)}" opacity="0.55"/>`;
    if (r() < 0.45) out += `<path d="${leaf(p[0], p[1], len * 0.75, ang - side * (30 + r() * 30), 0.4)}" fill="${greens[3]}" fill-opacity="0.6"/>`;
    if (r() < 0.16) { // tendril curl
      const rr = 5 * scale; out += `<path d="M${f1(p[0])} ${f1(p[1])}q${f1(side * rr)} ${f1(-rr * 1.6)} ${f1(side * rr * 2)} ${f1(-rr * 0.6)}q${f1(side * rr * 0.6)} ${f1(rr * 0.8)} ${f1(-side * rr * 0.4)} ${f1(rr * 0.9)}" fill="none" stroke="${greens[2]}" stroke-width="${f1(1.1 * scale)}" opacity="0.7"/>`;
    }
    if (r() < 0.2) { // blossom / berry cluster
      const bx = p[0] + side * 6 * scale, by = p[1] - 4 * scale;
      for (let k = 0; k < 4; k++) out += `<circle cx="${f1(bx + (r() - 0.5) * 12 * scale)}" cy="${f1(by + (r() - 0.5) * 12 * scale)}" r="${f1((3 + r() * 2.5) * scale)}" fill="${accent}" fill-opacity="${mode === "dark" ? 0.75 : 0.65}"/>`;
    }
    side = -side;
  }
  return out;
}

// ── the painter ─────────────────────────────────────────────────────────────
function paint({ seedKey, palette, motif, w, h, mode }) {
  const r = rng(hashStr(seedKey));
  const dark = mode === "dark";
  const paper = PAPER[mode];
  const greens = GREENS[mode];
  const seed = Math.floor(r() * 999);
  const S = Math.min(w, h) / 300;
  const wash = palette.map((c) => (dark ? mix(c, paper, 0.25) : c));
  const ink = dark ? mix(palette[0], "#EEF2E2", 0.55) : mix(palette[0], "#1E2A1E", 0.45);

  let blobs = "", edges = "";
  for (let i = 0; i < 5; i++) {
    const cx = w * (0.05 + r() * 0.9), cy = h * (0.1 + r() * 0.8), rad = Math.max(w, h) * (0.13 + r() * 0.17);
    const col = wash[i % wash.length];
    const d = blobPath(r, cx, cy, rad);
    blobs += `<path d="${d}" fill="${col}" fill-opacity="${f1((dark ? 0.38 : 0.3) + r() * 0.25)}"/>`;
    edges += `<path d="${d}" fill="none" stroke="${mix(col, dark ? "#000000" : "#2A2A1A", 0.25)}" stroke-width="${f1(3.2 * S)}" stroke-opacity="${dark ? 0.35 : 0.3}"/>`;
  }
  // A few pale "lifted" spots where the paper shows through.
  let lifts = "";
  for (let i = 0; i < 3; i++) lifts += `<path d="${blobPath(r, w * r(), h * r(), Math.min(w, h) * (0.08 + r() * 0.12))}" fill="${paper}" fill-opacity="0.55"/>`;

  // Vines: one rising from a bottom corner, one trailing from a top corner.
  const left = r() < 0.5;
  const v1 = left
    ? [[-10, h * 0.95], [w * 0.25, h * (0.55 + r() * 0.3)], [w * 0.35, h * 0.15], [w * (0.55 + r() * 0.15), -10]]
    : [[w + 10, h * 0.95], [w * 0.75, h * (0.55 + r() * 0.3)], [w * 0.65, h * 0.15], [w * (0.3 + r() * 0.15), -10]];
  const v2 = left
    ? [[w + 10, h * 0.05], [w * 0.85, h * 0.4], [w * 0.95, h * 0.7], [w * (0.72 + r() * 0.1), h + 10]]
    : [[-10, h * 0.05], [w * 0.15, h * 0.4], [w * 0.05, h * 0.7], [w * (0.18 + r() * 0.1), h + 10]];
  const vines = vine(r, v1, greens, wash[1], S * 1.15, mode) + vine(r, v2, greens, wash[2], S * 0.9, mode);

  // Emblem.
  const m = motif ? MOTIFS[motif] || MOTIFS.book : null;
  const size = Math.min(w, h) * 0.78;
  const mx = w * (w > h * 1.4 ? 0.68 : 0.5) - size / 2, my = h * 0.5 - size / 2;
  const k = size / 100;
  const halo = `<path d="${blobPath(r, 50, 52, 50)}" fill="${paper}" fill-opacity="${dark ? 0.5 : 0.62}"/>`;
  const mWash = !m ? "" : halo + m.f.map((d) => `<path d="${d}" fill="${wash[1]}" fill-opacity="${dark ? 0.8 : 0.72}"/>`).join("");
  const mInk = !m ? "" : m.s.map((d) => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${f1((3.4 / k) * S)}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.85"/>`).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice">
<defs>
<filter id="wc" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="${(0.011 / S).toFixed(4)}" numOctaves="3" seed="${seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${f1(40 * S)}" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="${f1(2.4 * S)}"/></filter>
<filter id="edge" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="${(0.011 / S).toFixed(4)}" numOctaves="3" seed="${seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${f1(40 * S)}" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="0.6"/></filter>
<filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="${seed + 7}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${f1(5 * S)}" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="0.5"/></filter>
<filter id="wcm" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="3" seed="${seed + 11}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="7" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="0.9"/></filter>
<filter id="softm" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.12" numOctaves="2" seed="${seed + 5}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="${seed + 3}" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 ${dark ? 1 : 0.2}  0 0 0 0 ${dark ? 1 : 0.18}  0 0 0 0 ${dark ? 1 : 0.1}  0 0 0 ${dark ? 0.07 : 0.11} 0"/></filter>
<radialGradient id="vig" cx="50%" cy="45%" r="75%"><stop offset="60%" stop-color="${paper}" stop-opacity="0"/><stop offset="100%" stop-color="${dark ? "#0A0F0B" : "#E7DFC8"}" stop-opacity="${dark ? 0.7 : 0.6}"/></radialGradient>
</defs>
<rect width="${w}" height="${h}" fill="${paper}"/>
<g filter="url(#wc)">${blobs}${lifts}</g>
<g filter="url(#edge)">${edges}</g>
<g filter="url(#soft)">${vines}</g>
${m ? `<g transform="translate(${f1(mx)} ${f1(my)}) scale(${f1(k * 100) / 100})"><g filter="url(#wcm)">${mWash}</g><g filter="url(#softm)">${mInk}</g></g>` : ""}
<rect width="${w}" height="${h}" filter="url(#grain)"/>
<rect width="${w}" height="${h}" fill="url(#vig)"/>
</svg>`;
}

const cache = new Map();
const toUri = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** Watercolor art for a book. shape: "banner" (wide) or "square". mode: "light" | "dark". */
export function bookArt(name, { shape = "banner", mode = "light" } = {}) {
  const key = `${name}|${shape}|${mode}`;
  if (!cache.has(key)) {
    const [w, h] = shape === "square" ? [360, 360] : [720, 300];
    cache.set(key, toUri(paint({ seedKey: name, palette: bookPalette(name), motif: bookTheme(name).motif, w, h, mode })));
  }
  return cache.get(key);
}

/** Generic botanical wash for page backgrounds and empty states (no emblem). */
export function botanicalArt({ w = 900, h = 600, mode = "light", seed = "Scripture", palette = ["#7FA68A", "#C9A25A", "#9DBB7E"], motif = null } = {}) {
  const key = `bg|${w}|${h}|${mode}|${seed}|${motif}`;
  if (!cache.has(key)) cache.set(key, toUri(paint({ seedKey: seed, palette, motif, w, h, mode })));
  return cache.get(key);
}
