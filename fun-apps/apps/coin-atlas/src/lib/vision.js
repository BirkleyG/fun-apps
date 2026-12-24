/* Judging a frame, cutting pieces out of it, and pairing two sides. Finding them is in detect.js. */

const toGrey = (d, i) => d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;

/** Focus, glare, darkness and movement for one small frame. */
export function measure(img, w, h, prevGrey, box) {
  const d = img.data;
  const g = new Float32Array(w * h);
  for (let i = 0; i < g.length; i += 1) g[i] = toGrey(d, i * 4);
  const bx = box || { x: 0.15, y: 0.15, w: 0.7, h: 0.7 };
  const x0 = Math.max(1, Math.round(bx.x * w));
  const y0 = Math.max(1, Math.round(bx.y * h));
  const x1 = Math.min(w - 1, Math.round((bx.x + bx.w) * w));
  const y1 = Math.min(h - 1, Math.round((bx.y + bx.h) * h));
  let [n, lap, lap2, hot, light, move] = [0, 0, 0, 0, 0, 0];
  for (let y = y0; y < y1; y += 1)
    for (let x = x0; x < x1; x += 1) {
      const i = y * w + x;
      const l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w];
      lap += l; lap2 += l * l; light += g[i]; n += 1;
      if (g[i] > 250) hot += 1;
    }
  if (prevGrey) {
    for (let i = 0; i < g.length; i += 3) move += Math.abs(g[i] - prevGrey[i]);
    move /= g.length / 3;
  }
  n = n || 1;
  return { grey: g, sharp: lap2 / n - (lap / n) ** 2, glare: hot / n, light: light / n, move: prevGrey ? move : 99 };
}

/** A tiny likeness of what is inside a box, evened out so that only the design counts. */
export function likeness(grey, w, h, box) {
  const N = 18;
  const o = [];
  for (let j = 0; j < N; j += 1)
    for (let i = 0; i < N; i += 1) {
      const [u, v] = [(i + 0.5) / N - 0.5, (j + 0.5) / N - 0.5];
      if (Math.hypot(u, v) > 0.46) continue;
      const t = ((box.turn || 0) * Math.PI) / 180;
      const [dx, dy] = [u * box.w * w, v * box.h * h];
      const x = Math.round((box.x + box.w / 2) * w + dx * Math.cos(t) - dy * Math.sin(t));
      const y = Math.round((box.y + box.h / 2) * h + dx * Math.sin(t) + dy * Math.cos(t));
      let [s, n] = [0, 0];
      for (let b = -2; b <= 2; b += 2) for (let a = -2; a <= 2; a += 2) if (x + a >= 0 && y + b >= 0 && x + a < w && y + b < h) { s += grey[(y + b) * w + x + a]; n += 1; }
      o.push(n ? s / n : 0);
    }
  const mean = o.reduce((s, q) => s + q, 0) / o.length;
  const size = Math.sqrt(o.reduce((s, q) => s + (q - mean) ** 2, 0)) || 1;
  return o.map((q) => (q - mean) / size);
}
/** 1 for the same picture, around 0 for a different one. */
export const alike = (a, b) => a.reduce((s, q, i) => s + q * b[i], 0);

/** What to tell the person holding the phone, or null when the light is good. */
export function lightingAdvice(m, bare) { // a dark table is not a dark room, so be slow to complain about one
  if (m.glare > 0.09) return "Glare. Tilt the phone or soften the light.";
  if (m.light < (bare ? 12 : 46)) return "Too dark. Move toward a window or turn on the torch.";
  return null;
}

/** Flatten four corners, in source pixels, into an upright rectangle. */
function flatten(source, quad, max) {
  const len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  let q = quad;
  if (len(q[0], q[1]) + len(q[3], q[2]) < len(q[1], q[2]) + len(q[0], q[3])) q = [q[3], q[0], q[1], q[2]]; // lay it down
  const rw = (len(q[0], q[1]) + len(q[3], q[2])) / 2;
  const rh = (len(q[1], q[2]) + len(q[0], q[3])) / 2;
  const k = Math.min(1, max / rw);
  const [W, H] = [Math.max(2, Math.round(rw * k)), Math.max(2, Math.round(rh * k))];
  // Read only the part of the photo the note is in, already at the size we need.
  const x0 = Math.min(...q.map((p) => p[0])) - 2;
  const y0 = Math.min(...q.map((p) => p[1])) - 2;
  const sw = Math.max(...q.map((p) => p[0])) + 2 - x0;
  const sh = Math.max(...q.map((p) => p[1])) + 2 - y0;
  const part = Object.assign(document.createElement("canvas"), { width: Math.ceil(sw * k), height: Math.ceil(sh * k) });
  const px = part.getContext("2d", { willReadFrequently: true });
  px.imageSmoothingQuality = "high";
  px.drawImage(source, x0, y0, sw, sh, 0, 0, sw * k, sh * k);
  const from = px.getImageData(0, 0, part.width, part.height);
  const [A, B, C, D] = q.map(([x, y]) => [(x - x0) * k, (y - y0) * k]);
  // The projective map from the unit square to the four corners.
  const [sx, sy] = [A[0] - B[0] + C[0] - D[0], A[1] - B[1] + C[1] - D[1]];
  const [ax, ay, bx, by] = [B[0] - C[0], B[1] - C[1], D[0] - C[0], D[1] - C[1]];
  const det = ax * by - bx * ay || 1e-9;
  const g = (sx * by - bx * sy) / det;
  const h = (ax * sy - sx * ay) / det;
  const m = [B[0] - A[0] + g * B[0], D[0] - A[0] + h * D[0], A[0], B[1] - A[1] + g * B[1], D[1] - A[1] + h * D[1], A[1]];
  const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const cx = c.getContext("2d");
  const to = cx.createImageData(W, H);
  const [pw, ph, s, d] = [part.width, part.height, from.data, to.data];
  for (let y = 0, o = 0; y < H; y += 1) {
    const v = (y + 0.5) / H;
    for (let x = 0; x < W; x += 1, o += 4) {
      const u = (x + 0.5) / W;
      const z = g * u + h * v + 1;
      const X = Math.max(0, Math.min(pw - 1.01, (m[0] * u + m[1] * v + m[2]) / z - 0.5));
      const Y = Math.max(0, Math.min(ph - 1.01, (m[3] * u + m[4] * v + m[5]) / z - 0.5));
      const i = ((Y | 0) * pw + (X | 0)) * 4;
      const [fx, fy] = [X - (X | 0), Y - (Y | 0)];
      for (let n = 0; n < 3; n += 1) d[o + n] = (s[i + n] * (1 - fx) + s[i + 4 + n] * fx) * (1 - fy) + (s[i + pw * 4 + n] * (1 - fx) + s[i + pw * 4 + 4 + n] * fx) * fy;
      d[o + 3] = 255;
    }
  }
  cx.putImageData(to, 0, 0);
  return c;
}

/** Cut one piece out of the full-size frame as a JPEG: a coin made round again, a note made square. */
export function crop(source, sw, sh, box, max = box.bill ? 1400 : 900) {
  if (box.quad) return flatten(source, box.quad.map(([x, y]) => [x * sw, y * sh]), max).toDataURL("image/jpeg", 0.88);
  const pad = box.round ? 0.07 : box.bill ? 0.012 : 0.03;
  const e = box.ring;
  let w = (e ? Math.max(e.a, e.b) * 2 : box.w) * sw * (1 + pad * 2);
  let h = box.h * sh * (1 + pad * 2);
  if (box.round) w = h = e ? w : Math.max(w, h);
  const cx = (box.x + box.w / 2) * sw;
  const cy = (box.y + box.h / 2) * sh;
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  const x = c.getContext("2d");
  x.imageSmoothingQuality = "high";
  x.translate(c.width / 2, c.height / 2);
  x.scale(k, k);
  if (e) { // a tilted phone sees an ellipse: stretch it back into a circle
    const t = (e.turn * Math.PI) / 180;
    const r = Math.max(e.a, e.b);
    x.rotate(t);
    x.scale(r / e.a, r / e.b);
    x.rotate(-t);
  } else if (box.turn) x.rotate((-box.turn * Math.PI) / 180);
  x.drawImage(source, -cx, -cy);
  return c.toDataURL("image/jpeg", 0.88);
}

/** Pair fronts with backs by where each piece sat on the tray, nearest pairs first. */
export function pairSides(fronts, backs) {
  const centre = (b) => [b.x + b.w / 2, b.y + b.h / 2];
  const all = [];
  fronts.forEach((f, i) => backs.forEach((b, j) => {
    const [a, c] = [centre(f), centre(b)];
    all.push([Math.hypot(a[0] - c[0], a[1] - c[1]), i, j]);
  }));
  all.sort((a, b) => a[0] - b[0]);
  const pair = new Array(fronts.length).fill(null);
  const used = new Set();
  all.forEach(([d, i, j]) => {
    if (pair[i] === null && !used.has(j) && d < Math.max(fronts[i].w, fronts[i].h) * 1.6) { pair[i] = j; used.add(j); }
  });
  return pair;
}
