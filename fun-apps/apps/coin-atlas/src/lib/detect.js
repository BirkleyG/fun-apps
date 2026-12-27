/*
  Finding coins and notes on a real table.

  A photo of the bare table teaches learnTable() three things: the colours it is made of, how rough it is, and how the
  light falls across it. None of that depends on where exactly the phone was held, so the later photos need not line up.
  In each new frame the light is fitted afresh, whatever is not table is a piece, and then the true edge is traced: a
  circle (or the ellipse a tilted phone makes of it) for a coin, four straight sides for a note.
  Without a table photo the edge of the frame stands in for one.
*/

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const quantile = (list, q) => { const s = Float32Array.from(list).sort(); return s[clamp(Math.floor(s.length * q), 0, s.length - 1)] || 0; };
const median = (list) => quantile(list, 0.5);

/* ---------- what a pixel is: brightness on a log scale, two shades of colour, and roughness ---------- */

function features(img, w, h) {
  const d = img.data;
  const n = w * h;
  const L = new Float32Array(n);
  const a = new Float32Array(n);
  const b = new Float32Array(n);
  const g = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const r = d[i * 4];
    const q = d[i * 4 + 1];
    const u = d[i * 4 + 2];
    const s = r + q + u;
    L[i] = Math.log(s / 3 + 8);
    a[i] = (r - q) / (s + 40);
    b[i] = (u - (r + q) / 2) / (s + 40);
  }
  for (let y = 1; y < h - 1; y += 1)
    for (let x = 1; x < w - 1; x += 1) {
      const i = y * w + x;
      g[i] = Math.hypot(L[i + 1] - L[i - 1], L[i + w] - L[i - w]);
    }
  return { L, a: blur(a, w, h), b: blur(b, w, h), g, w, h };
}

/** 3×3 mean. */
function blur(src, w, h) {
  const t = new Float32Array(src.length);
  const o = new Float32Array(src.length);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) { const i = y * w + x; t[i] = (src[x ? i - 1 : i] + src[i] + src[x < w - 1 ? i + 1 : i]) / 3; }
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) { const i = y * w + x; o[i] = (t[y ? i - w : i] + t[i] + t[y < h - 1 ? i + w : i]) / 3; }
  return o;
}

/* ---------- light: a smooth curved sheet of brightness ---------- */

const terms = (x, y, k) => (k === 3 ? [1, x, y] : [1, x, y, x * x, x * y, y * y]);
function solve(A, v) {
  const n = v.length;
  for (let c = 0; c < n; c += 1) {
    let p = c;
    for (let r = c + 1; r < n; r += 1) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [v[c], v[p]] = [v[p], v[c]];
    const q = A[c][c] || 1e-9;
    for (let r = 0; r < n; r += 1) if (r !== c) { const f = A[r][c] / q; for (let k = c; k < n; k += 1) A[r][k] -= f * A[c][k]; v[r] -= f * v[c]; }
  }
  return v.map((x, i) => x / (A[i][i] || 1e-9));
}
function fitSheet(ids, val, w, h, k) {
  const A = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (__, j) => (i === j ? 1e-3 * ids.length * (i ? 0.02 : 0) : 0)));
  const v = new Array(k).fill(0);
  ids.forEach((i) => {
    const t = terms((i % w) / w - 0.5, ((i / w) | 0) / h - 0.5, k);
    for (let r = 0; r < k; r += 1) { v[r] += t[r] * val(i); for (let c = 0; c < k; c += 1) A[r][c] += t[r] * t[c]; }
  });
  return solve(A, v);
}
function sheet(c, w, h) {
  const o = new Float32Array(w * h);
  const [c0, c1, c2, c3 = 0, c4 = 0, c5 = 0] = c;
  for (let y = 0, i = 0; y < h; y += 1) {
    const v = y / h - 0.5;
    for (let x = 0; x < w; x += 1, i += 1) { const u = x / w - 0.5; o[i] = c0 + c1 * u + c2 * v + c3 * u * u + c4 * u * v + c5 * v * v; }
  }
  return o;
}

/* ---------- the table ---------- */

/** Its colours, as a handful of clusters in (brightness, shade, shade). */
function clusters(ids, l, f) {
  const pts = ids.map((i) => [l(i), f.a[i], f.b[i]]).sort((p, q) => p[0] - q[0]);
  const scale = [0.12, 0.03, 0.03];
  let cs = Array.from({ length: 9 }, (_, k) => [...pts[Math.floor(((k + 0.5) / 9) * pts.length)]]);
  let own;
  for (let round = 0; round < 8; round += 1) {
    own = cs.map(() => []);
    pts.forEach((p) => {
      let [best, at] = [1e9, 0];
      cs.forEach((c, k) => { const q = ((p[0] - c[0]) / scale[0]) ** 2 + ((p[1] - c[1]) / scale[1]) ** 2 + ((p[2] - c[2]) / scale[2]) ** 2; if (q < best) { best = q; at = k; } });
      own[at].push(p);
    });
    cs = cs.map((c, k) => (own[k].length ? [0, 1, 2].map((j) => own[k].reduce((s, p) => s + p[j], 0) / own[k].length) : c));
  }
  return cs.map((c, k) => ({ c, n: own[k].length, s: [0, 1, 2].map((j) => clamp(Math.sqrt(own[k].reduce((s, p) => s + (p[j] - c[j]) ** 2, 0) / (own[k].length || 1)), j ? 0.0075 : 0.035, j ? 0.02 : 0.11)) }))
    .filter((c) => c.n > pts.length * 0.012);
}

function describe(f, ids) {
  let use = ids;
  let c;
  for (let round = 0; round < 3; round += 1) {
    c = fitSheet(use, (i) => f.L[i], f.w, f.h, round ? 6 : 3);
    const s = sheet(c, f.w, f.h);
    const off = quantile(ids.map((i) => Math.abs(f.L[i] - s[i])), 0.9);
    use = ids.filter((i) => Math.abs(f.L[i] - s[i]) <= off * 1.5);
  }
  const s = sheet(c, f.w, f.h);
  const soft = blur(f.g, f.w, f.h);
  return { colours: clusters(ids, (i) => f.L[i] - s[i], f), rough: quantile(ids.map((i) => soft[i]), 0.98), edge: quantile(ids.map((i) => f.g[i]), 0.95) };
}

const every = (w, h, step, keep) => { const o = []; for (let y = 2; y < h - 2; y += step) for (let x = 2; x < w - 2; x += step) if (keep(x, y)) o.push(y * w + x); return o; };
const rimOf = (w, h, part) => { const m = Math.max(3, Math.round(w * part)); return every(w, h, 1, (x, y) => (x < m || y < m || x >= w - m || y >= h - m)); };

/** Learn the bare table from its own photo. */
export function learnTable(img, w, h) {
  const f = features(img, w, h);
  const t = describe(f, every(w, h, 3, () => true));
  // Bold patterns and strong textures leave a coin nowhere to stand out.
  const spread = t.colours.reduce((o, c) => { for (let j = 0; j < 3; j += 1) { o[j][0] = Math.min(o[j][0], c.c[j]); o[j][1] = Math.max(o[j][1], c.c[j]); } return o; }, [[9, -9], [9, -9], [9, -9]]).map(([lo, hi]) => hi - lo);
  return { ...t, busy: spread[0] / 1.2 + spread[1] * 4 + spread[2] * 4 };
}

/** The edge of the frame, less any colour found in only one stretch of it: that is a piece lying across the edge. */
function describeRim(f) {
  const rim = rimOf(f.w, f.h, 0.045);
  const first = describe(f, rim);
  const { w, h } = f;
  const mid = median(rim.map((i) => f.L[i]));
  const nearest = (i) => {
    let [best, at] = [1e9, 0];
    first.colours.forEach((c, k) => { const q = ((f.a[i] - c.c[1]) / c.s[1]) ** 2 + ((f.b[i] - c.c[2]) / c.s[2]) ** 2 + ((f.L[i] - mid - c.c[0]) / 0.12) ** 2; if (q < best) { best = q; at = k; } });
    return at;
  };
  const PARTS = 24;
  const where = first.colours.map(() => new Array(PARTS).fill(0));
  const own = rim.map((i) => {
    const k = nearest(i);
    where[k][Math.floor(((Math.atan2(((i / w) | 0) / h - 0.5, (i % w) / w - 0.5) / Math.PI + 1) / 2) * PARTS) % PARTS] += 1;
    return k;
  });
  const local = where.map((parts) => {
    const all = parts.reduce((x, y) => x + y, 0);
    let most = 0;
    for (let k = 0; k < PARTS; k += 1) most = Math.max(most, [0, 1, 2, 3, 4, 5].reduce((t, j) => t + parts[(k + j) % PARTS], 0));
    return all > 0 && most > all * 0.9;
  });
  const rest = rim.filter((_, n) => !local[own[n]]);
  return rest.length > rim.length * 0.6 && rest.length < rim.length ? describe(f, rest) : null;
}

/** How far each pixel is from being table. Above 1 it is something else. */
function strangeness(f, table) {
  const s = compare(f, table);
  if (!table) return s;
  // If even the edge of the frame is strange this is some other table: forget the photo and go by the frame.
  const rim = rimOf(f.w, f.h, 0.045);
  table.odd = rim.reduce((n, i) => n + (s.e[i] > 1 ? 1 : 0), 0) / rim.length;
  return table.odd > 0.6 ? compare(f, null) : s;
}
function compare(f, table) {
  const { w, h, L, a, b } = f;
  const rim = rimOf(w, h, 0.045).filter((_, k, l) => l.length < 3000 || k % 3 === 0);
  const t = table || describe(f, rim);
  const n = w * h;
  // The phone moved and the camera re-balanced itself: find the light and the tint again, from whatever looks like table.
  let [da, db] = [0, 0];
  const mix = (j) => { const all = t.colours.reduce((s, c) => s + c.n, 0); return t.colours.reduce((s, c) => s + c.c[j] * c.n, 0) / all; };
  da = clamp(median(rim.map((i) => a[i])) - mix(1), -0.03, 0.03);
  db = clamp(median(rim.map((i) => b[i])) - mix(2), -0.03, 0.03);
  const nearest = (i, l) => {
    let [best, at] = [1e9, t.colours[0]];
    for (const c of t.colours) {
      const q = ((l - c.c[0]) / c.s[0]) ** 2 + ((a[i] - da - c.c[1]) / c.s[1]) ** 2 + ((b[i] - db - c.c[2]) / c.s[2]) ** 2;
      if (q < best) { best = q; at = c; }
    }
    return [Math.sqrt(best), at];
  };
  let light = sheet(fitSheet(rim, (i) => L[i], w, h, 3), w, h);
  const all = every(w, h, Math.max(3, Math.round(w / 70)), () => true);
  for (let round = 0; round < 4; round += 1) {
    const near = [];
    const own = new Map();
    all.concat(rim).forEach((i) => { const [q, c] = nearest(i, L[i] - light[i]); if (q < (round ? 3 : 4)) { near.push(i); own.set(i, c); } });
    if (near.length < 60) break;
    light = sheet(fitSheet(near, (i) => L[i] - own.get(i).c[0], w, h, 6), w, h);
    da = clamp(da + median(near.map((i) => a[i] - da - own.get(i).c[1])), -0.04, 0.04);
    db = clamp(db + median(near.map((i) => b[i] - db - own.get(i).c[2])), -0.04, 0.04);
  }
  const soft = blur(f.g, w, h);
  const rough = Math.max(0.05, t.rough * 1.35);
  const kinds = Float32Array.from(t.colours.flatMap((c) => [...c.c, ...c.s.map((v) => 1 / v)]));
  const d = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const l = L[i] - light[i];
    const smooth = soft[i] < rough;
    let best = 1e9;
    for (let k = 0; k < kinds.length; k += 6) {
      let dl = l - kinds[k];
      // A shadow is the same table, only darker and just as smooth.
      if (smooth && dl < 0 && dl > -0.75) dl *= 0.42;
      dl *= kinds[k + 3];
      const p = (a[i] - da - kinds[k + 1]) * kinds[k + 4];
      const u = (b[i] - db - kinds[k + 2]) * kinds[k + 5];
      const q = dl * dl + p * p + u * u;
      if (q < best) best = q;
    }
    d[i] = Math.min(4, Math.sqrt(best) / 3.6);
  }
  const e = blur(d, w, h);
  for (let i = 0; i < n; i += 1) e[i] = Math.max(e[i], Math.min(2.5, soft[i] / rough));
  return { e, table: t };
}

/* ---------- blobs ---------- */

/** Distance from each foreground pixel to the background (chamfer, good to a few percent). */
function distances(on, w, h) {
  const D = new Float32Array(w * h);
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : D[y * w + x]);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1)
      if (on[y * w + x]) D[y * w + x] = Math.min(at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414);
  for (let y = h - 1; y >= 0; y -= 1)
    for (let x = w - 1; x >= 0; x -= 1)
      if (on[y * w + x])
        D[y * w + x] = Math.min(D[y * w + x], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414);
  return D;
}
function grow(on, w, h, r) { // r > 0 swells, r < 0 shrinks
  const src = r > 0 ? on.map((v) => 1 - v) : on;
  const D = distances(src, w, h);
  const o = new Uint8Array(w * h);
  // distances() treats the frame as background, so shrinking nibbles at the frame's edge, which is harmless.
  for (let i = 0; i < o.length; i += 1) o[i] = r > 0 ? (on[i] || (D[i] <= r && D[i] > 0 && !atRim(i, w, h)) ? 1 : 0) : D[i] > -r ? 1 : 0;
  return o;
}
const atRim = (i, w, h) => { const x = i % w; const y = (i / w) | 0; return x < 2 || y < 2 || x > w - 3 || y > h - 3; };
function fill(on, w, h) { // whatever the outside cannot reach is inside something
  const out = new Uint8Array(w * h);
  const stack = [];
  const seed = (i) => { if (!on[i] && !out[i]) { out[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x += 1) { seed(x); seed((h - 1) * w + x); }
  for (let y = 0; y < h; y += 1) { seed(y * w); seed(y * w + w - 1); }
  while (stack.length) {
    const i = stack.pop();
    const x = i % w;
    if (x > 0) seed(i - 1);
    if (x < w - 1) seed(i + 1);
    if (i >= w) seed(i - w);
    if (i < w * (h - 1)) seed(i + w);
  }
  return out.map((v) => 1 - v);
}

/** The tightest rectangle at any angle round a blob: how a banknote looks when it is not quite straight. */
function tightRect(cells, on, w, h) {
  const rim = cells.filter((i) => { const x = i % w; return !x || x === w - 1 || i < w || i >= w * (h - 1) || !on[i - 1] || !on[i + 1] || !on[i - w] || !on[i + w]; });
  let best = null;
  for (let deg = -45; deg < 45; deg += 1.5) {
    const c = Math.cos((deg * Math.PI) / 180);
    const s = Math.sin((deg * Math.PI) / 180);
    let [u0, u1, v0, v1] = [1e9, -1e9, 1e9, -1e9];
    for (const i of rim) {
      const x = i % w;
      const y = (i / w) | 0;
      const u = x * c + y * s;
      const v = y * c - x * s;
      if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
    }
    const rw = u1 - u0 + 1;
    const rh = v1 - v0 + 1;
    if (!best || rw * rh < best.rw * best.rh) {
      const [u, v] = [(u0 + u1) / 2, (v0 + v1) / 2];
      best = { deg, rw, rh, cx: u * c - v * s, cy: u * s + v * c };
    }
  }
  return { ...best, fill: cells.length / (best.rw * best.rh), aspect: Math.max(best.rw, best.rh) / Math.min(best.rw, best.rh) };
}

/** Separate shapes in a mask, in pixels. */
function shapes(on, w, h, minR) {
  const D = distances(on, w, h);
  const label = new Int32Array(w * h);
  const found = [];
  for (let s = 0, n = 0; s < on.length; s += 1) {
    if (!on[s] || label[s]) continue;
    n += 1;
    const cells = [s];
    label[s] = n;
    let [x0, y0, x1, y1, peak] = [w, h, 0, 0, 0];
    let top = s;
    for (let k = 0; k < cells.length; k += 1) {
      const i = cells[k];
      const x = i % w;
      const y = (i / w) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      if (D[i] > peak) { peak = D[i]; top = i; }
      const go = (j) => { if (on[j] && !label[j]) { label[j] = n; cells.push(j); } };
      if (x > 0) go(i - 1); if (x < w - 1) go(i + 1); if (y > 0) go(i - w); if (y < h - 1) go(i + w);
    }
    if (peak < minR) continue;
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    const full = cells.length / (bw * bh);
    const circle = cells.length / (Math.PI * peak * peak);
    const aspect = Math.max(bw, bh) / Math.min(bw, bh);
    const deep = { cx: top % w, cy: (top / w) | 0, r: peak };
    if (circle < 1.32 && aspect < 1.3) { found.push({ x0, y0, bw, bh, round: true, deep }); continue; }
    let t = tightRect(cells, on, w, h);
    if (!(t.fill > 0.84)) { // perhaps a note with a scrap of shadow or pattern stuck to it: drop whatever is thin
      const only = new Uint8Array(w * h);
      cells.forEach((i) => { only[i] = D[i] > peak * 0.55 ? 1 : 0; });
      const body = grow(only, w, h, peak * 0.55);
      const kept = cells.filter((i) => body[i]);
      if (kept.length > cells.length * 0.7) { const u = tightRect(kept, body, w, h); if (u.fill > 0.88 && u.aspect > 1.35 && u.aspect < 3.4) t = u; }
    }
    if (t.fill > 0.84 && t.aspect > 1.35 && t.aspect < 3.4) {
      found.push({ x0: t.cx - t.rw / 2, y0: t.cy - t.rh / 2, bw: t.rw, bh: t.rh, round: false, bill: true, turn: t.deg, deep, fill: t.fill });
    } else if (full > 0.82 && aspect < 3.2) {
      found.push({ x0, y0, bw, bh, round: false, deep });
    } else {
      // Touching coins: take the deepest point, claim its circle, repeat.
      const left = cells.filter((i) => D[i] >= minR).sort((p, q) => D[q] - D[p]);
      const got = [];
      left.forEach((i) => {
        const c = { x: i % w, y: (i / w) | 0, r: D[i] };
        if (c.r > peak * 0.42 && got.every((q) => Math.hypot(q.x - c.x, q.y - c.y) > (q.r + c.r) * 0.82)) got.push(c);
      });
      if (got.length > 1) got.forEach((c) => found.push({ x0: c.x - c.r, y0: c.y - c.r, bw: c.r * 2, bh: c.r * 2, round: true, deep: { cx: c.x, cy: c.y, r: c.r }, split: true }));
      else found.push({ x0, y0, bw, bh, round: aspect < 1.3, deep, loose: true });
    }
  }
  return found;
}

function maskOf(e, w, h, cut) {
  let on = new Uint8Array(w * h);
  for (let i = 0; i < on.length; i += 1) on[i] = e[i] > cut ? 1 : 0;
  on = fill(grow(grow(on, w, h, 1.5), w, h, -1.5), w, h);
  return grow(grow(on, w, h, -2), w, h, 2);
}

/* ---------- edges ---------- */

const sample = (m, w, h, x, y) => { // bilinear
  const x0 = clamp(Math.floor(x), 0, w - 2);
  const y0 = clamp(Math.floor(y), 0, h - 2);
  const [u, v] = [clamp(x - x0, 0, 1), clamp(y - y0, 0, 1)];
  const i = y0 * w + x0;
  return (m[i] * (1 - u) + m[i + 1] * u) * (1 - v) + (m[i + w] * (1 - u) + m[i + w + 1] * u) * v;
};

/** Where a line from inside to outside leaves the piece: → [distance, strength]. */
function crossing(f, e, x, y, dx, dy, from, to, step, floor) {
  const n = Math.max(4, Math.round((to - from) / step));
  const at = (m, k) => sample(m, f.w, f.h, x + dx * (from + k * step), y + dy * (from + k * step));
  const L = Array.from({ length: n + 3 }, (_, k) => at(f.L, k - 1));
  const A = Array.from({ length: n + 3 }, (_, k) => at(f.a, k - 1));
  const B = Array.from({ length: n + 3 }, (_, k) => at(f.b, k - 1));
  const E = Array.from({ length: n + 3 }, (_, k) => Math.min(1.6, at(e, k - 1)));
  // How much stranger the inside is than the outside, for a split at each point.
  const sum = [0];
  E.forEach((v) => sum.push(sum.at(-1) + v));
  let best = [0, 0];
  const S = [];
  const J = [];
  for (let k = 1; k <= n; k += 1) {
    const reach = Math.min(k, n + 2 - k, Math.max(3, Math.round(n * 0.22)));
    const drop = (sum[k + 1] - sum[k + 1 - reach]) / reach - (sum[k + 1 + reach] - sum[k + 1]) / reach;
    const jump = Math.abs(L[k + 1] - L[k - 1]) + (Math.abs(A[k + 1] - A[k - 1]) + Math.abs(B[k + 1] - B[k - 1])) * 3;
    J.push(jump);
    S.push(Math.min(3, jump / floor) * 0.5 + Math.max(0, drop) * 1.7);
  }
  const top = Math.max(...S);
  // Of the strong places, the outermost: a coin has rings inside its edge, a table has none outside it.
  for (let k = S.length - 1; k >= 0; k -= 1) if (S[k] > top * 0.72 && S[k] >= (S[k - 1] || 0) && S[k] >= (S[k + 1] || 0)) {
    let at = k; // then settle on the steepest point close by, which is the edge itself
    const near = Math.max(2, Math.round(0.025 * (from + to) / 2 / step));
    for (let j = Math.max(0, k - near); j <= Math.min(S.length - 1, k + 1); j += 1) if (J[j] > J[at]) at = j;
    best = [from + (at + 1) * step, S[k]];
    break;
  }
  return best;
}

/** Least-squares ellipse through points about (cx, cy). Falls back to a circle when the points cannot say. */
function fitEllipse(pts, cx, cy, r) {
  const P = pts.map(([x, y]) => [(x - cx) / r, (y - cy) / r]);
  // A x² + B xy + C y² + D x + E y = 1
  const M = Array.from({ length: 5 }, () => new Array(5).fill(0));
  const v = new Array(5).fill(0);
  P.forEach(([x, y]) => { const t = [x * x, x * y, y * y, x, y]; for (let i = 0; i < 5; i += 1) { v[i] += t[i]; for (let j = 0; j < 5; j += 1) M[i][j] += t[i] * t[j]; } });
  const [A, B, C, D, E] = solve(M, v);
  const det = 4 * A * C - B * B;
  if (!(det > 0)) return null;
  const x0 = (B * E - 2 * C * D) / det;
  const y0 = (B * D - 2 * A * E) / det;
  const F = 1 + A * x0 * x0 + B * x0 * y0 + C * y0 * y0;
  const turn = 0.5 * Math.atan2(B, A - C);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const p = (A * c * c + B * c * s + C * s * s) / F;
  const q = (A * s * s - B * c * s + C * c * c) / F;
  if (!(p > 0 && q > 0)) return null;
  const [ra, rb] = [1 / Math.sqrt(p), 1 / Math.sqrt(q)];
  if (Math.min(ra, rb) / Math.max(ra, rb) < 0.8) return null;
  return { cx: cx + x0 * r, cy: cy + y0 * r, a: ra * r, b: rb * r, turn };
}
function fitCircle(pts) {
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const v = [0, 0, 0];
  const [mx, my] = [0, 1].map((j) => pts.reduce((s, p) => s + p[j], 0) / pts.length);
  pts.forEach(([X, Y]) => { const [x, y] = [X - mx, Y - my]; const t = [x, y, 1]; const z = x * x + y * y; for (let i = 0; i < 3; i += 1) { v[i] += t[i] * z; for (let j = 0; j < 3; j += 1) M[i][j] += t[i] * t[j]; } });
  const [p, q, k] = solve(M, v);
  const r = Math.sqrt(Math.max(0, k + (p * p + q * q) / 4));
  return { cx: mx + p / 2, cy: my + q / 2, a: r, b: r, turn: 0 };
}
const offRing = (q, x, y) => { // signed distance from the ellipse, near enough
  const [c, s] = [Math.cos(q.turn), Math.sin(q.turn)];
  const [u, v] = [(x - q.cx) * c + (y - q.cy) * s, (y - q.cy) * c - (x - q.cx) * s];
  const k = Math.hypot(u / q.a, v / q.b) || 1e-6;
  return Math.hypot(u, v) * (1 - 1 / k);
};

/** Trace a coin's edge from a rough centre and radius. → ellipse in pixels with `score` 0..1. */
function traceRing(f, e, table, c, span = [0.62, 1.42]) {
  const N = 96;
  const floor = Math.max(0.045, table.edge * 1.1);
  let q = { cx: c.cx, cy: c.cy, a: c.r, b: c.r, turn: 0 };
  let good = [];
  for (let round = 0; round < 3; round += 1) {
    const r = (q.a + q.b) / 2;
    const [s0, s1] = round ? [0.86, 1.14] : span;
    const pts = [];
    for (let k = 0; k < N; k += 1) {
      const t = (k / N) * 2 * Math.PI;
      const [dx, dy] = [Math.cos(t), Math.sin(t)];
      const [at, how] = crossing(f, e, q.cx, q.cy, dx, dy, r * s0, r * s1, Math.max(0.5, r / 90), floor);
      const [x, y] = [q.cx + dx * at, q.cy + dy * at];
      if (how > 0.55 && x > 1 && y > 1 && x < f.w - 2 && y < f.h - 2) pts.push([x, y, how]);
    }
    if (pts.length < N * 0.35) return null;
    // The circle most of the edge agrees on (three points at a time), then an ellipse through those that agree.
    let best = null;
    for (let k = 0; k < 90; k += 1) {
      const i = (k * 37) % pts.length;
      const m = Math.floor(pts.length * (0.28 + ((k * 13) % 9) / 90));
      const g = fitCircle([pts[i], pts[(i + m) % pts.length], pts[(i + 2 * m) % pts.length]]);
      if (!(g.a > r * 0.55 && g.a < r * 1.5) || Math.hypot(g.cx - q.cx, g.cy - q.cy) > r * 0.5) continue;
      let votes = 0;
      pts.forEach((p) => { const o = Math.abs(offRing(g, p[0], p[1])) / g.a; if (o < 0.05) votes += 1 - o * 10; });
      votes *= 1 + (g.a / r - 1) * 0.25; // of two rings equally clear, the outer
      if (!best || votes > best.votes) best = { ...g, votes };
    }
    if (!best) return null;
    let fit = best;
    [0.055, 0.04, 0.03].forEach((tol) => {
      good = pts.filter((p) => Math.abs(offRing(fit, p[0], p[1])) < fit.a * tol);
      if (good.length < N * 0.3) return;
      const el = good.length > N * 0.55 && fitEllipse(good, fit.cx, fit.cy, fit.a);
      fit = el || fitCircle(good);
    });
    q = fit;
  }
  const r = (q.a + q.b) / 2;
  if (!(r > 3)) return null;
  // Strange inside, ordinary just outside.
  let [inn, out, n] = [0, 0, 0];
  for (let k = 0; k < N; k += 1) {
    const t = (k / N) * 2 * Math.PI;
    for (const s of [0.55, 0.8, 0.92]) inn += Math.min(1.3, sample(e, f.w, f.h, q.cx + Math.cos(t) * r * s, q.cy + Math.sin(t) * r * s)) / 3;
    const [x, y] = [q.cx + Math.cos(t) * r * 1.13, q.cy + Math.sin(t) * r * 1.13];
    if (x > 1 && y > 1 && x < f.w - 2 && y < f.h - 2) { out += Math.min(1.3, sample(e, f.w, f.h, x, y)); n += 1; }
  }
  const support = good.length / N;
  const contrast = inn / N - out / (n || 1);
  return { ...q, r, support, contrast, score: clamp(support * 0.75 + contrast * 0.55, 0, 1) };
}

/** Circles by their edges alone, for a coin the same colour as the table. */
function hough(f, table, rMin, rMax) {
  const { w, h, L, g } = f;
  const S = 3;
  const [W, H] = [Math.ceil(w / S), Math.ceil(h / S)];
  const acc = new Float32Array(W * H);
  const cut = Math.max(0.05, table.edge * 1.15);
  const pts = [];
  for (let y = 2; y < h - 2; y += 1)
    for (let x = 2; x < w - 2; x += 1) {
      const i = y * w + x;
      if (g[i] < cut) continue;
      const [gx, gy] = [(L[i + 1] - L[i - 1]) / g[i], (L[i + w] - L[i - w]) / g[i]];
      pts.push([x, y]);
      for (let r = rMin; r <= rMax; r += S)
        for (const s of [-1, 1]) {
          const [X, Y] = [Math.round((x + gx * r * s) / S), Math.round((y + gy * r * s) / S)];
          if (X > 0 && Y > 0 && X < W && Y < H) acc[Y * W + X] += 1 / r;
        }
    }
  const smooth = blur(acc, W, H);
  const tops = [];
  for (let k = 0; k < 3; k += 1) {
    let at = 0;
    for (let i = 0; i < smooth.length; i += 1) if (smooth[i] > smooth[at]) at = i;
    if (!smooth[at]) break;
    const [cx, cy] = [(at % W) * S, ((at / W) | 0) * S];
    const byR = new Float32Array(Math.ceil(rMax) + 4);
    pts.forEach(([x, y]) => { const r = Math.round(Math.hypot(x - cx, y - cy)); if (r >= rMin && r <= rMax) byR[r] += 1 / r; });
    const sm = byR.map((_, i) => (byR[i - 2] || 0) + (byR[i - 1] || 0) + byR[i] + (byR[i + 1] || 0) + (byR[i + 2] || 0));
    const peak = Math.max(...sm);
    let r = 0;
    sm.forEach((v, i) => { if (v > peak * 0.7) r = Math.max(r, i); });
    tops.push({ cx, cy, r });
    for (let y = -6; y <= 6; y += 1) for (let x = -6; x <= 6; x += 1) { const i = at + y * W + x; if (smooth[i]) smooth[i] = 0; }
  }
  return tops;
}

/** Notes by their edges alone: four straight sides at right angles, whatever is printed inside or woven outside. */
function rectangles(f, table) {
  const { w, h, L, g } = f;
  const cut = Math.max(0.05, table.edge * 0.8);
  const pts = [];
  const turns = new Float32Array(60); // direction of the edges, a right angle being a full round
  for (let y = 2; y < h - 2; y += 1)
    for (let x = 2; x < w - 2; x += 1) {
      const i = y * w + x;
      if (g[i] < cut) continue;
      const t = ((Math.atan2(L[i + w] - L[i - w], L[i + 1] - L[i - 1]) * 180) / Math.PI + 360) % 90;
      pts.push([x, y, t, Math.atan2(L[i + w] - L[i - w], L[i + 1] - L[i - 1])]);
      turns[Math.floor(t / 1.5) % 60] += 1;
    }
  const S = 2;
  const R = Math.ceil(Math.hypot(w, h) / 2 / S) + 2;
  const N = R * 2;
  const smooth = turns.map((v, k) => v + turns[(k + 1) % 60] * 0.7 + turns[(k + 59) % 60] * 0.7);
  const found = [];
  const left = smooth.slice();
  for (let round = 0; round < 3; round += 1) {
    let k = 0;
    left.forEach((v, j) => { if (v > left[k]) k = j; });
    for (let j = -3; j <= 3; j += 1) left[(k + j + 60) % 60] = 0;
    const deg = k * 1.5 + 0.75;
    const rad = (deg * Math.PI) / 180;
    const [c, s] = [Math.cos(rad), Math.sin(rad)];
    // Edges that run across (their sides face along u) and edges that run along, each on a turned grid.
    const maps = [new Uint8Array(N * N), new Uint8Array(N * N)];
    pts.forEach(([x, y, t, a]) => {
      const off = Math.abs(((t - deg + 135) % 90) - 45);
      if (off > 9) return;
      const facing = Math.abs(Math.cos(a - rad)) > 0.7 ? 0 : 1;
      const u = Math.round(((x - w / 2) * c + (y - h / 2) * s) / S) + R;
      const v = Math.round(((y - h / 2) * c - (x - w / 2) * s) / S) + R;
      for (let j = -1; j <= 1; j += 1) { // a side may wander a little
        const [p, q] = facing ? [u, v + j] : [u + j, v];
        if (p >= 0 && q >= 0 && p < N && q < N) maps[facing][q * N + p] = 1;
      }
    });
    // Running totals along each line, so that any stretch can be measured at once.
    const total = maps.map((m, facing) => {
      const o = new Int32Array(N * (N + 1));
      for (let line = 0; line < N; line += 1) for (let j = 0; j < N; j += 1) o[line * (N + 1) + j + 1] = o[line * (N + 1) + j] + m[facing ? line * N + j : j * N + line];
      return o;
    });
    const area = (w * h) / (S * S);
    const base = maps.map((m) => m.reduce((x, y) => x + y, 0) / area);
    const share = (facing, line, from, to) => {
      const v = (total[facing][line * (N + 1) + to] - total[facing][line * (N + 1) + from]) / (to - from);
      return Math.max(0, (v - base[facing]) / (1 - base[facing] || 1)); // beyond what the pattern would give by chance
    };
    const strong = total.map((o) => {
      const len = Math.round((w * 0.16) / S);
      const best = Array.from({ length: N }, (_, line) => { let m = 0; for (let j = 0; j + len <= N; j += 3) m = Math.max(m, o[line * (N + 1) + j + len] - o[line * (N + 1) + j]); return m; });
      const o2 = [];
      const order = best.map((v, line) => [v, line]).sort((p, q) => q[0] - p[0]);
      for (const [v, line] of order) { if (o2.length >= 22 || v < len * 0.45) break; if (o2.every((q) => Math.abs(q - line) > 2)) o2.push(line); }
      return o2.sort((p, q) => p - q);
    });
    const [us, vs] = strong;
    for (let i = 0; i < us.length; i += 1) for (let j = i + 1; j < us.length; j += 1)
      for (let m = 0; m < vs.length; m += 1) for (let n = m + 1; n < vs.length; n += 1) {
        const [bw, bh] = [us[j] - us[i], vs[n] - vs[m]];
        const aspect = Math.max(bw, bh) / Math.min(bw, bh);
        if (aspect < 1.6 || aspect > 2.9 || Math.max(bw, bh) * S < w * 0.3) continue;
        const sides = [share(0, us[i], vs[m], vs[n]), share(0, us[j], vs[m], vs[n]), share(1, vs[m], us[i], us[j]), share(1, vs[n], us[i], us[j])];
        const worst = Math.min(...sides);
        if (worst < 0.4) continue;
        const score = worst * 0.5 + (sides[0] + sides[1] + sides[2] + sides[3]) / 8 + (Math.max(bw, bh) * S) / w * 0.25;
        const [u, v] = [((us[i] + us[j]) / 2 - R) * S, ((vs[m] + vs[n]) / 2 - R) * S];
        found.push({ cx: w / 2 + u * c - v * s, cy: h / 2 + u * s + v * c, bw: bw * S, bh: bh * S, turn: deg > 45 ? deg - 90 : deg, swap: deg > 45, score });
      }
  }
  return found.sort((p, q) => q.score - p.score).slice(0, 2).map((q) => (q.swap ? { ...q, bw: q.bh, bh: q.bw } : q));
}

/** Trace a note's four sides from a rough rectangle. → quad in pixels, clockwise from its top left. */
function traceQuad(f, e, table, t, reach = 0.11) {
  const rad = (t.turn * Math.PI) / 180;
  const [ux, uy] = [Math.cos(rad), Math.sin(rad)];
  const [vx, vy] = [-uy, ux];
  const [hw, hh] = [t.bw / 2, t.bh / 2];
  const floor = Math.max(0.045, table.edge * 1.1);
  const wide = Math.max(4, Math.min(t.bw, t.bh) * reach);
  let clear = 0;
  const lines = [[ux, uy, hw, vx, vy, hh], [vx, vy, hh, ux, uy, hw], [-ux, -uy, hw, vx, vy, hh], [-vx, -vy, hh, ux, uy, hw]].map(([nx, ny, out, sx, sy, half]) => {
    const pts = [];
    const N = 40;
    for (let k = 0; k < N; k += 1) {
      const s = ((k + 0.5) / N - 0.5) * 2 * half * 0.92;
      const [bx, by] = [t.cx + sx * s, t.cy + sy * s];
      const [at, how] = crossing(f, e, bx, by, nx, ny, out - wide, out + wide, Math.max(0.5, wide / 24), floor);
      if (how > 0.5) pts.push([s, at]);
    }
    // The straight line most of the side agrees on.
    let best = { m: 0, c: out, votes: 0 };
    for (let i = 0; i < pts.length; i += 1)
      for (let j = i + 6; j < pts.length; j += 3) {
        const m = (pts[j][1] - pts[i][1]) / (pts[j][0] - pts[i][0]);
        if (Math.abs(m) > 0.12) continue;
        const c = pts[i][1] - m * pts[i][0];
        let votes = 0;
        pts.forEach(([s, a]) => { if (Math.abs(a - c - m * s) < Math.max(0.8, wide * 0.09)) votes += 1; });
        if (votes > best.votes) best = { m, c, votes };
      }
    clear += best.votes / N / 4;
    const on = pts.filter(([s, a]) => Math.abs(a - best.c - best.m * s) < Math.max(1, wide * 0.11));
    if (on.length > 5) {
      const [ms, ma] = [0, 1].map((q) => on.reduce((z, p) => z + p[q], 0) / on.length);
      const m = on.reduce((z, p) => z + (p[0] - ms) * (p[1] - ma), 0) / (on.reduce((z, p) => z + (p[0] - ms) ** 2, 0) || 1);
      best = { m, c: ma - m * ms };
    }
    return [[t.cx + nx * best.c, t.cy + ny * best.c], [sx + nx * best.m, sy + ny * best.m]];
  });
  const meet = ([p, d], [q, k]) => { const z = d[0] * k[1] - d[1] * k[0] || 1e-9; const s = ((q[0] - p[0]) * k[1] - (q[1] - p[1]) * k[0]) / z; return [p[0] + d[0] * s, p[1] + d[1] * s]; };
  const [right, foot, left, head] = lines;
  return { quad: [meet(head, left), meet(head, right), meet(foot, right), meet(foot, left)], clear };
}

/* ---------- results, in 0..1 of the image ---------- */

function asRing(q, w, h) {
  const [c, s] = [Math.cos(q.turn), Math.sin(q.turn)];
  const ex = Math.hypot(q.a * c, q.b * s);
  const ey = Math.hypot(q.a * s, q.b * c);
  // Both radii and cy are in units of the image's width, so the ellipse keeps its shape.
  return { x: (q.cx - ex) / w, y: (q.cy - ey) / h, w: (ex * 2) / w, h: (ey * 2) / h, round: true, bill: false, turn: 0,
    ring: { cx: q.cx / w, cy: q.cy / w, a: q.a / w, b: q.b / w, turn: (q.turn * 180) / Math.PI }, score: q.score };
}
const asBox = (f, w, h, score) => ({ x: f.x0 / w, y: f.y0 / h, w: f.bw / w, h: f.bh / h, round: !!f.round, bill: !!f.bill, turn: f.turn || 0, score });
function asQuad(quad, w, h, score) {
  const mid = [0, 1].map((k) => quad.reduce((s, p) => s + p[k], 0) / 4);
  const len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const bw = (len(quad[0], quad[1]) + len(quad[3], quad[2])) / 2;
  const bh = (len(quad[1], quad[2]) + len(quad[0], quad[3])) / 2;
  const turn = (Math.atan2(quad[1][1] + quad[2][1] - quad[0][1] - quad[3][1], quad[1][0] + quad[2][0] - quad[0][0] - quad[3][0]) * 180) / Math.PI;
  return { ...asBox({ x0: mid[0] - bw / 2, y0: mid[1] - bh / 2, bw, bh, bill: true, turn }, w, h, score), quad: quad.map(([x, y]) => [x / w, y / h]) };
}
const px = (b, w, h) => ({ cx: (b.x + b.w / 2) * w, cy: (b.y + b.h / 2) * h, bw: b.w * w, bh: b.h * h, turn: b.turn || 0 });

/**
 * Everything on the table, in reading order:
 * [{ x, y, w, h, round, bill, turn, score }] in 0..1 of the image. For a note the box is the note itself, turned by `turn`.
 */
export function findPieces(img, w, h, table = null) {
  const f = features(img, w, h);
  const s = strangeness(f, table);
  const found = shapes(maskOf(s.e, w, h, 1), w, h, Math.min(w, h) * 0.028).filter((q) => q.bw < w * 0.97 || q.bh < h * 0.97);
  const list = found.map((q) => {
    if (q.round) {
      const ring = traceRing(f, s.e, s.table, { cx: q.x0 + q.bw / 2, cy: q.y0 + q.bh / 2, r: q.split ? q.deep.r : (q.bw + q.bh) / 4 }, [0.7, 1.22]);
      if (ring && ring.support > 0.5 && Math.abs(ring.r / ((q.bw + q.bh) / 4) - 1) < 0.25) return asRing(ring, w, h);
    }
    return asBox(q, w, h, 0.6);
  });
  const row = median(list.map((q) => q.h)) || 1;
  const mid = (q) => q.y + q.h / 2;
  const rows = [];
  [...list].sort((p, q) => mid(p) - mid(q)).forEach((q) => {
    const r = rows.at(-1);
    if (r && mid(q) - mid(r[0]) < row * 0.6) r.push(q);
    else rows.push([q]);
  });
  return rows.flatMap((r) => r.sort((p, q) => p.x - q.x));
}

/** The one piece this photo is of, or null when there is only table. */
export function findOne(img, w, h, table = null) {
  const f = features(img, w, h);
  let [score, box] = search(f, strangeness(f, table));
  if (!table && score < 0.72) { // the piece may lie across the edge of the frame, which was taken for the table
    const t = describeRim(f);
    if (t) { const again = search(f, compare(f, t)); if (again[0] > score) [score, box] = again; }
  }
  return score > 0.42 ? box : null;
}
function search(f, s, notes = false) {
  const { w, h } = f;
  const central = (cx, cy) => 1 - 0.55 * Math.hypot(cx / w - 0.5, (cy / h - 0.5) * 0.8);
  const options = [];
  const ring = (c, bonus = 0) => {
    const q = traceRing(f, s.e, s.table, c);
    if (!q || q.r < w * 0.09 || q.r > w * 0.52 || q.support < 0.42 || q.contrast < (q.support > 0.7 ? 0 : 0.12)) return;
    options.push([(q.score + bonus) * central(q.cx, q.cy) * (0.8 + Math.min(0.2, q.r / w)), asRing(q, w, h)]);
  };
  const sure = () => options.some((o) => o[0] > 0.72); // a clear answer needs no second opinion
  for (const cut of [1, 0.7]) {
    if (sure()) break;
    shapes(maskOf(s.e, w, h, cut), w, h, w * 0.07).forEach((q) => {
      if (q.bw > w * 0.97 && q.bh > h * 0.97) return;
      const [cx, cy] = [q.x0 + q.bw / 2, q.y0 + q.bh / 2];
      if (q.bill && q.bw > w * 0.2) {
        const t = traceQuad(f, s.e, s.table, { cx, cy, bw: q.bw, bh: q.bh, turn: q.turn });
        options.push([(0.45 + t.clear * 0.55 + (q.fill - 0.84)) * central(cx, cy), asQuad(t.quad, w, h, clamp(0.3 + t.clear * 0.7, 0, 1))]);
      } else if (!notes) {
        ring({ cx, cy, r: (q.bw + q.bh) / 4 }, q.round ? 0.08 : 0);
        ring(q.deep);
        if (!q.round && !q.loose) options.push([0.5 * central(cx, cy), asBox(q, w, h, 0.5)]);
      }
    });
  }
  if (!sure() && !notes) hough(f, s.table, w * 0.12, w * 0.48).forEach((c) => ring(c));
  if (!sure()) rectangles(f, s.table).forEach((q) => {
    const t = traceQuad(f, s.e, s.table, q, 0.05);
    if (t.clear > 0.5) options.push([(0.1 + q.score * 0.45 + t.clear * 0.4) * central(q.cx, q.cy), asQuad(t.quad, w, h, clamp(0.1 + q.score * 0.4 + t.clear * 0.4, 0, 1))]);
  });
  options.sort((p, q) => q[0] - p[0]);
  return options[0] || [0, null];
}

/** Trace the edge again on a sharper copy of the photo, looking only around the piece. `box` comes from findOne or findPieces. */
export function refine(img, w, h, box, table = null) {
  const p = px(box, w, h);
  const rad = (p.turn * Math.PI) / 180;
  const [ex, ey] = box.bill
    ? [Math.abs(Math.cos(rad)) * p.bw + Math.abs(Math.sin(rad)) * p.bh, Math.abs(Math.sin(rad)) * p.bw + Math.abs(Math.cos(rad)) * p.bh]
    : [p.bw, p.bh];
  const pad = 0.16 * Math.min(ex, ey) + 6;
  const x0 = Math.round(clamp(p.cx - ex / 2 - pad, 0, w - 8));
  const y0 = Math.round(clamp(p.cy - ey / 2 - pad, 0, h - 8));
  const W = Math.round(clamp(p.cx + ex / 2 + pad, x0 + 8, w)) - x0;
  const H = Math.round(clamp(p.cy + ey / 2 + pad, y0 + 8, h)) - y0;
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y += 1) data.set(img.data.subarray(((y + y0) * w + x0) * 4, ((y + y0) * w + x0 + W) * 4), y * W * 4);
  const f = features({ data }, W, H);
  const s = strangeness(f, table && { ...table, edge: table.edge * 0.6, rough: table.rough * 0.7 }); // finer pixels change more slowly
  const [cx, cy] = [p.cx - x0, p.cy - y0];
  if (box.bill) {
    const t = traceQuad(f, s.e, s.table, { ...p, cx, cy }, 0.05);
    return t.clear > 0.5 ? asQuad(t.quad.map(([x, y]) => [x + x0, y + y0]), w, h, box.score) : box;
  }
  if (box.round) {
    const r = (p.bw + p.bh) / 4;
    const q = traceRing(f, s.e, s.table, { cx, cy, r }, [0.9, 1.1]);
    if (q && q.support > 0.5 && Math.abs(q.r / r - 1) < 0.08) return { ...asRing({ ...q, cx: q.cx + x0, cy: q.cy + y0 }, w, h), score: box.score };
  }
  return box;
}

/* ---------- banknotes only: used when the person has said that is what they are photographing ---------- */

/**
 * Notes laid side by side run together, and what is printed on them looks like a tray of coins. So take each patch of
 * not-table and keep cutting it along straight lines, gaps first and then the edges of touching paper, until every part
 * has the proportions of one note.
 */
function cutUp(f, e, cells, out, depth = 0) {
  const { w, h, L, g } = f;
  const least = w * w * 0.012;
  if (cells.length < least) return;
  const own = new Uint8Array(w * h);
  cells.forEach((i) => { own[i] = 1; });
  const t = tightRect(cells, own, w, h);
  const one = t.fill > 0.8 && t.aspect > 1.45 && t.aspect < 3;
  const floor = 0.06;
  let best = null;
  if (depth < 7) for (const off of [0, -1.5, 1.5, -3, 3]) {
    const rad = ((t.deg + off) * Math.PI) / 180;
    const [c, s] = [Math.cos(rad), Math.sin(rad)];
    const reach = Math.hypot(t.rw, t.rh) / 2 + 4;
    const N = Math.ceil(reach); // bins of two pixels either way
    const M = N * 2 + 2;
    // For each place along each line: is there paper, a gap, an edge that faces across the line?
    const seen = [new Uint8Array(M * M), new Uint8Array(M * M)];
    for (const i of cells) {
      const x = (i % w) - t.cx;
      const y = ((i / w) | 0) - t.cy;
      const u = Math.floor((x * c + y * s) / 2) + (N >> 1) + 1;
      const v = Math.floor((y * c - x * s) / 2) + (N >> 1) + 1;
      if (u < 0 || v < 0 || u >= M || v >= M) continue;
      const bare = e[i] < 0.8 ? 2 : 0;
      let [across, along] = [0, 0];
      if (g[i] > floor && i > w && i < w * (h - 1)) {
        const [gx, gy] = [(L[i + 1] - L[i - 1]) / g[i], (L[i + w] - L[i - w]) / g[i]];
        if (Math.abs(gx * c + gy * s) > 0.86) across = 4;
        if (Math.abs(gy * c - gx * s) > 0.86) along = 4;
      }
      seen[0][u * M + v] |= 1 | bare | across; // lines of constant u
      seen[1][v * M + u] |= 1 | bare | along;
    }
    seen.forEach((m, axis) => {
      const lines = [];
      for (let k = 0; k < M; k += 1) {
        let [n, gap, edge] = [0, 0, 0];
        for (let j = 0; j < M; j += 1) { const q = m[k * M + j]; if (q) { n += 1; if (q & 2) gap += 1; if (q & 4) edge += 1; } }
        lines.push({ n, gap, edge });
      }
      const used = lines.map((q, k) => (q.n ? k : -1)).filter((k) => k >= 0);
      const [lo, hi] = [used[0], used.at(-1)];
      const wide = Math.max(...lines.map((q) => q.n));
      const span = hi - lo + 1;
      const typical = median(lines.slice(lo, hi + 1).map((q) => q.edge / (q.n || 1)));
      for (let k = lo + 2; k <= hi - 2; k += 1) {
        const q = lines[k];
        const gap = (wide - q.n + q.gap) / wide; // paper missing from the line counts as gap
        const edge = Math.max(0, (q.edge / wide - typical) / (1 - typical || 1));
        // Whoever cuts must leave pieces that could be notes: neither side thinner than the shortest note is tall.
        const [p, r] = [(k - lo) / span, (hi - k) / span];
        if (Math.min(p, r) * span * 2 < w * 0.09) continue;
        const long = wide >= span; // the line runs the long way
        const score = Math.max(gap, one && !long ? 0 : edge * 0.95) + (gap > 0.5 ? 0.1 : 0) - Math.abs(off) * 0.004;
        if (!best || score > best.score) best = { score, axis, at: k, c, s, N, gap };
      }
    });
  }
  if (best && best.score > (one ? 0.72 : 0.42)) {
    const parts = [[], []];
    for (const i of cells) {
      const x = (i % w) - t.cx;
      const y = ((i / w) | 0) - t.cy;
      const k = Math.floor((best.axis ? y * best.c - x * best.s : x * best.c + y * best.s) / 2) + (best.N >> 1) + 1;
      if (k === best.at && best.gap > 0.4) continue;
      parts[k > best.at ? 1 : 0].push(i);
    }
    parts.forEach((q) => cutUp(f, e, q, out, depth + 1));
    return;
  }
  if (t.fill > 0.72 && t.aspect > 1.4 && t.aspect < 3.2) out.push(t);
}

function patches(on, w, h) {
  const seen = new Uint8Array(w * h);
  const all = [];
  for (let s = 0; s < on.length; s += 1) {
    if (!on[s] || seen[s]) continue;
    const cells = [s];
    seen[s] = 1;
    for (let k = 0; k < cells.length; k += 1) {
      const i = cells[k];
      const x = i % w;
      const go = (j) => { if (on[j] && !seen[j]) { seen[j] = 1; cells.push(j); } };
      if (x > 0) go(i - 1); if (x < w - 1) go(i + 1); if (i >= w) go(i - w); if (i < w * (h - 1)) go(i + w);
    }
    all.push(cells);
  }
  return all;
}

const inOrder = (list) => {
  const row = median(list.map((q) => q.h)) || 1;
  const mid = (q) => q.y + q.h / 2;
  const rows = [];
  [...list].sort((p, q) => mid(p) - mid(q)).forEach((q) => { const r = rows.at(-1); if (r && mid(q) - mid(r[0]) < row * 0.6) r.push(q); else rows.push([q]); });
  return rows.flatMap((r) => r.sort((p, q) => p.x - q.x));
};

/** Every rectangle with the proportions of a note whose four sides all show as straight edges, whatever lies between. */
function frames(f, table, least, rounds) {
  const { w, h, L, g } = f;
  const cut = Math.max(0.05, table.edge * 0.8);
  const pts = [];
  const turns = new Float32Array(90);
  for (let y = 2; y < h - 2; y += 1)
    for (let x = 2; x < w - 2; x += 1) {
      const i = y * w + x;
      if (g[i] < cut) continue;
      const a = Math.atan2(L[i + w] - L[i - w], L[i + 1] - L[i - 1]);
      const t = ((a * 180) / Math.PI + 360) % 90;
      pts.push([x - w / 2, y - h / 2, t, a]);
      turns[Math.floor(t) % 90] += 1;
    }
  const S = 2;
  const R = Math.ceil(Math.hypot(w, h) / 2 / S) + 2;
  const N = R * 2;
  const left = turns.map((v, k) => v + (turns[(k + 1) % 90] + turns[(k + 89) % 90]) * 0.7);
  const found = new Map(); // of near-identical ones only the best
  for (let round = 0; round < rounds; round += 1) {
    let k = 0;
    left.forEach((v, j) => { if (v > left[k]) k = j; });
    if (!left[k]) break;
    for (let j = -1; j <= 1; j += 1) left[(k + j + 90) % 90] = 0;
    const deg = k + 0.5;
    const rad = (deg * Math.PI) / 180;
    const [c, s] = [Math.cos(rad), Math.sin(rad)];
    const maps = [new Uint8Array(N * N), new Uint8Array(N * N)];
    for (const [x, y, t, a] of pts) {
      if (Math.abs(((t - deg + 135) % 90) - 45) > 12) continue;
      const facing = Math.abs(Math.cos(a - rad)) > 0.7 ? 0 : 1;
      const u = Math.round((x * c + y * s) / S) + R;
      const v = Math.round((y * c - x * s) / S) + R;
      const [line, at] = facing ? [v, u] : [u, v];
      for (let j = -1; j <= 1; j += 1) if (line + j >= 0 && line + j < N && at >= 0 && at < N) maps[facing][(line + j) * N + at] = 1;
    }
    const total = maps.map((m) => {
      const o = new Int32Array(N * (N + 1));
      for (let line = 0; line < N; line += 1) for (let j = 0; j < N; j += 1) o[line * (N + 1) + j + 1] = o[line * (N + 1) + j] + m[line * N + j];
      return o;
    });
    const share = (facing, line, from, to) => (total[facing][line * (N + 1) + to] - total[facing][line * (N + 1) + from]) / (to - from);
    const [us, vs] = total.map((o) => {
      const len = Math.round((w * least * 0.5) / S);
      const order = [];
      for (let line = 0; line < N; line += 1) {
        let m = 0;
        for (let j = 0; j + len <= N; j += 2) m = Math.max(m, o[line * (N + 1) + j + len] - o[line * (N + 1) + j]);
        if (m > len * 0.6) order.push([m, line]);
      }
      order.sort((p, q) => q[0] - p[0]);
      const keep = [];
      for (const [, line] of order) { if (keep.length >= 34) break; if (keep.every((q) => Math.abs(q - line) > 1)) keep.push(line); }
      return keep.sort((p, q) => p - q);
    });
    for (let i = 0; i < us.length; i += 1) for (let j = i + 1; j < us.length; j += 1) {
      const bw = us[j] - us[i];
      for (let m = 0; m < vs.length; m += 1) for (let n = m + 1; n < vs.length; n += 1) {
        const bh = vs[n] - vs[m];
        const long = Math.max(bw, bh);
        const aspect = long / Math.min(bw, bh);
        if (aspect < 1.65 || aspect > 2.75 || long * S < w * least) continue;
        const a = share(0, us[i], vs[m], vs[n]);
        if (a < 0.42) continue;
        const b = share(0, us[j], vs[m], vs[n]);
        if (b < 0.42) continue;
        const p = share(1, vs[m], us[i], us[j]);
        if (p < 0.42) continue;
        const q = share(1, vs[n], us[i], us[j]);
        if (q < 0.42) continue;
        const [u, v] = [((us[i] + us[j]) / 2 - R) * S, ((vs[m] + vs[n]) / 2 - R) * S];
        const first = Math.min(a, b, p, q) * 0.5 + (a + b + p + q) / 8;
        const [cx, cy] = [w / 2 + u * c - v * s, h / 2 + u * s + v * c];
        const key = ((((cx + 60) >> 2) * 256 + ((cy + 60) >> 2)) * 256 + (bw >> 1)) * 256 + (bh >> 1);
        const was = found.get(key);
        if (was && was.first >= first) continue;
        found.set(key, { cx, cy, ...(deg > 45 ? { bw: bh * S, bh: bw * S, turn: deg - 90 } : { bw: bw * S, bh: bh * S, turn: deg }), first });
      }
    }
  }
  return [...found.values()];
}

/** How much two rectangles share, as a part of the smaller. */
function shared(p, q) {
  const [a, b] = p.bw * p.bh < q.bw * q.bh ? [p, q] : [q, p];
  if (Math.hypot(a.cx - b.cx, a.cy - b.cy) > (Math.hypot(a.bw, a.bh) + Math.hypot(b.bw, b.bh)) / 2) return 0;
  const at = (r) => { const t = (r.turn * Math.PI) / 180; return [Math.cos(t), Math.sin(t)]; };
  const [[c, s], [k, z]] = [at(a), at(b)];
  let n = 0;
  for (let i = 0; i < 10; i += 1) for (let j = 0; j < 6; j += 1) {
    const [u, v] = [((i + 0.5) / 10 - 0.5) * a.bw, ((j + 0.5) / 6 - 0.5) * a.bh];
    const [x, y] = [a.cx + u * c - v * s - b.cx, a.cy + u * s + v * c - b.cy];
    if (Math.abs(x * k + y * z) < b.bw / 2 && Math.abs(y * k - x * z) < b.bh / 2) n += 1;
  }
  return n / 60;
}

/** How well a rectangle explains the photo as one note: clear sides, something other than table inside, no cut through the middle. */
function judge(f, e, table, r) {
  const { w, h, L } = f;
  const rad = (r.turn * Math.PI) / 180;
  const [c, s] = [Math.cos(rad), Math.sin(rad)];
  const cut = Math.max(0.05, table.edge * 0.8);
  const facing = (x, y, nx, ny) => { // is there an edge here that faces this way?
    for (let k = -2; k <= 2; k += 1) {
      const X = Math.round(x + nx * k);
      const Y = Math.round(y + ny * k);
      if (X < 1 || Y < 1 || X > w - 2 || Y > h - 2) return 0.5;
      const i = Y * w + X;
      const [gx, gy] = [L[i + 1] - L[i - 1], L[i + w] - L[i - w]];
      const d = Math.abs(gx * nx + gy * ny);
      if (d > cut && d > Math.hypot(gx, gy) * 0.86) return 1;
    }
    return 0;
  };
  const strange = (x, y) => sample(e, w, h, x, y);
  const N = 36;
  const line = (along, at) => { // the share of a line that is edge; `at` runs from -1, one side, to 1, the other
    let n = 0;
    for (let k = 0; k < N; k += 1) {
      const q = ((k + 0.5) / N - 0.5) * 0.94;
      const [u, v] = along ? [q * r.bw, (at * r.bh) / 2] : [(at * r.bw) / 2, q * r.bh];
      const [x, y] = [r.cx + u * c - v * s, r.cy + u * s + v * c];
      const [nx, ny] = along ? [-s, c] : [c, s];
      const out = 4 * Math.sign(at); // a side may also show as piece within and table without
      n += Math.max(facing(x, y, nx, ny), Math.abs(at) === 1 && strange(x - nx * out, y - ny * out) - strange(x + nx * out, y + ny * out) > 0.5 ? 1 : 0);
    }
    return n / N;
  };
  const sides = [line(1, -1), line(1, 1), line(0, -1), line(0, 1)];
  let inside = 0;
  for (let i = 0; i < 16; i += 1) for (let j = 0; j < 8; j += 1) {
    const [u, v] = [((i + 0.5) / 16 - 0.5) * r.bw * 0.94, ((j + 0.5) / 8 - 0.5) * r.bh * 0.94];
    inside += Math.min(1, sample(e, w, h, r.cx + u * c - v * s, r.cy + u * s + v * c)) / 128;
  }
  // Four notes in a block have the shape of one. The seam between them gives them away.
  const seam = Math.max(...[-0.06, -0.03, 0, 0.03, 0.06].map((k) => line(1, k)));
  const worst = Math.min(...sides);
  // Just inside each side there should be paper, not a strip of table reaching to the next note.
  const rim = [[1, -1], [1, 1], [0, -1], [0, 1]].map(([along, at]) => {
    let n = 0;
    for (let k = 0; k < 24; k += 1) {
      const q = ((k + 0.5) / 24 - 0.5) * 0.9;
      const [u, v] = along ? [q * r.bw, at * (r.bh / 2 - 3)] : [at * (r.bw / 2 - 3), q * r.bh];
      n += Math.min(1, strange(r.cx + u * c - v * s, r.cy + u * s + v * c)) / 24;
    }
    return n;
  });
  const strip = Math.max(0, inside - Math.min(...rim));
  return { worst, inside, seam, score: worst * 0.35 + (sides[0] + sides[1] + sides[2] + sides[3]) * 0.1 + inside * 0.35 - Math.max(0, seam - 0.6) * 1.2 - strip * 0.35 };
}

function settleOn(good, clash) {
  let best = { total: -1, on: [] };
  for (const by of [(r) => r.gain, (r) => r.score, (r) => r.score + r.gain / (good[0].gain * 3)]) {
    const on = new Set();
    const add = (i) => {
      const against = [...on].filter((j) => clash[i][j]);
      if (against.reduce((t, j) => t + good[j].gain, 0) * 1.0001 >= good[i].gain && against.length) return false;
      against.forEach((j) => on.delete(j));
      on.add(i);
      return true;
    };
    good.map((_, i) => i).sort((p, q) => by(good[q]) - by(good[p])).forEach((i) => { if ([...on].every((j) => !clash[i][j])) on.add(i); });
    for (let round = 0, moved = true; moved && round < 12; round += 1) {
      moved = false;
      good.forEach((_, i) => { if (!on.has(i) && add(i)) moved = true; });
      // One wrong piece can stand in the way of several right ones: take each away and see what fits in its place.
      for (const out of [...on]) {
        const rest = [...on].filter((j) => j !== out);
        const into = [];
        let sum = 0;
        good.map((_, i) => i).filter((i) => i !== out && clash[i][out] && rest.every((j) => !clash[i][j])).sort((p, q) => good[q].gain - good[p].gain)
          .forEach((i) => { if (into.every((j) => !clash[i][j])) { into.push(i); sum += good[i].gain; } });
        if (sum > good[out].gain * 1.001) { on.delete(out); into.forEach((i) => on.add(i)); moved = true; }
      }
    }
    const total = [...on].reduce((t, i) => t + good[i].gain, 0);
    if (total > best.total) best = { total, on: [...on] };
  }
  return best.on.map((i) => good[i]);
}

/** Every banknote on the table, in reading order. Never a coin. `quick` looks at fewer possibilities, for the live picture. */
export function findNotes(img, w, h, table = null, quick = false) {
  const f = features(img, w, h);
  const s = strangeness(f, table);
  const cutouts = [];
  patches(maskOf(s.e, w, h, 1), w, h).forEach((cells) => cutUp(f, s.e, cells, cutouts));
  const list = cutouts.filter((t) => Math.max(t.rw, t.rh) > w * 0.2).map((t) => ({ cx: t.cx, cy: t.cy, bw: t.rw, bh: t.rh, turn: t.deg }));
  const edges = frames(f, s.table, 0.26, quick ? 3 : 5);
  edges.forEach((r) => { r.first *= r.bw ** 0.4; });
  edges.sort((p, q) => q.first - p.first);
  for (const r of edges) {
    if (list.length > (quick ? 130 : 420)) break;
    if (list.every((q) => Math.abs(q.cx - r.cx) > 4 || Math.abs(q.cy - r.cy) > 4 || Math.abs(q.bw - r.bw) > 6 || Math.abs(q.bh - r.bh) > 6)) list.push(r);
  }
  const good = list.map((r) => ({ ...r, ...judge(f, s.e, s.table, r) })).filter((r) => r.inside > 0.3 && r.worst > 0.3 && r.score > 0.55)
    .map((r) => ({ ...r, gain: (r.score - 0.4) ** 4 * (r.bw * r.bh) ** 0.6 })).sort((p, q) => q.gain - p.gain).slice(0, quick ? 80 : 240);
  const clash = good.map((p, i) => good.map((q, j) => i !== j && shared(p, q) > 0.14));
  // The set that explains the most paper without overlapping: start from the clearest and swap while that helps.
  const kept = settleOn(good, clash);
  return inOrder(kept.map((r) => {
    const q = traceQuad(f, s.e, s.table, r, 0.05);
    return q.clear > 0.5 ? asQuad(q.quad, w, h, clamp(r.score + 0.1, 0, 1)) : asBox({ x0: r.cx - r.bw / 2, y0: r.cy - r.bh / 2, bw: r.bw, bh: r.bh, bill: true, turn: r.turn }, w, h, clamp(r.score, 0, 1));
  }));
}

/** The one banknote this photo is of, or null. Coins are ignored. */
export function findNote(img, w, h, table = null) {
  const f = features(img, w, h);
  let [score, box] = search(f, strangeness(f, table), true);
  if (!table && score < 0.72) {
    const t = describeRim(f);
    if (t) { const again = search(f, compare(f, t), true); if (again[0] > score) [score, box] = again; }
  }
  return score > 0.42 ? box : null;
}
