/* Finding coins and notes on a plain background, in the browser, a few times a second. */

const toGrey = (d, i) => d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;

function median(list) {
  const s = [...list].sort((a, b) => a - b);
  return s[s.length >> 1] || 0;
}

/** Foreground mask: how far each pixel is from the colour of the table. */
function mask(img, w, h) {
  const d = img.data;
  const edge = [[], [], []];
  const m = Math.max(2, Math.round(w * 0.025));
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2)
      if (x < m || y < m || x >= w - m || y >= h - m) {
        const i = (y * w + x) * 4;
        edge[0].push(d[i]);
        edge[1].push(d[i + 1]);
        edge[2].push(d[i + 2]);
      }
  const bg = edge.map(median);
  const diff = new Float32Array(w * h);
  const hist = new Uint32Array(256);
  for (let i = 0; i < diff.length; i += 1) {
    const r = d[i * 4] - bg[0];
    const g = d[i * 4 + 1] - bg[1];
    const b = d[i * 4 + 2] - bg[2];
    // A shadow only darkens the table, so distance in brightness counts for less than distance in colour.
    const l = (r + g + b) / 3;
    const c = Math.hypot(r - l, g - l, b - l);
    diff[i] = Math.min(255, Math.abs(l) * 0.9 + c * 1.6);
    hist[diff[i] | 0] += 1;
  }
  // Otsu's threshold, with a floor so an empty table stays empty.
  let sum = 0;
  hist.forEach((n, v) => { sum += n * v; });
  let wb = 0;
  let sb = 0;
  let best = 0;
  let cut = 26;
  hist.forEach((n, v) => {
    wb += n;
    if (!wb || wb === diff.length) return;
    sb += n * v;
    const mb = sb / wb;
    const mf = (sum - sb) / (diff.length - wb);
    const s = wb * (diff.length - wb) * (mb - mf) ** 2;
    if (s > best) { best = s; cut = v; }
  });
  cut = Math.max(26, Math.min(cut * 0.72, 90));
  const on = new Uint8Array(w * h);
  for (let i = 0; i < on.length; i += 1) on[i] = diff[i] > cut ? 1 : 0;

  // Fill holes: whatever the outside cannot reach is inside something.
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
  for (let i = 0; i < on.length; i += 1) on[i] = out[i] ? 0 : 1;
  return on;
}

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

/**
 * → [{ x, y, w, h, round, bill, turn }] in 0..1 of the image, reading order.
 * For a banknote the box is the note itself and `turn` is how many degrees it is rotated about its centre.
 */
export function findPieces(img, w, h) {
  const on = mask(img, w, h);
  const D = distances(on, w, h);
  const label = new Int32Array(w * h);
  const found = [];
  const minR = Math.min(w, h) * 0.028;
  for (let s = 0, n = 0; s < on.length; s += 1) {
    if (!on[s] || label[s]) continue;
    n += 1;
    const cells = [s];
    label[s] = n;
    let [x0, y0, x1, y1, peak] = [w, h, 0, 0, 0];
    for (let k = 0; k < cells.length; k += 1) {
      const i = cells[k];
      const x = i % w;
      const y = (i / w) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      peak = Math.max(peak, D[i]);
      [x > 0 && i - 1, x < w - 1 && i + 1, y > 0 && i - w, y < h - 1 && i + w].forEach((j) => {
        if (j !== false && on[j] && !label[j]) { label[j] = n; cells.push(j); }
      });
    }
    if (peak < minR) continue;
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    const fill = cells.length / (bw * bh);
    const circle = cells.length / (Math.PI * peak * peak);
    const aspect = Math.max(bw, bh) / Math.min(bw, bh);
    if (circle < 1.32 && aspect < 1.3) {
      found.push({ x0, y0, bw, bh, round: true });
      continue;
    }
    const t = tightRect(cells, on, w, h);
    if (t.fill > 0.87 && t.aspect > 1.35 && t.aspect < 3.4) {
      found.push({ x0: t.cx - t.rw / 2, y0: t.cy - t.rh / 2, bw: t.rw, bh: t.rh, round: false, bill: true, turn: t.deg });
    } else if (fill > 0.82 && aspect < 3.2) {
      found.push({ x0, y0, bw, bh, round: false });
    } else {
      // Touching coins: take the deepest point, claim its circle, repeat.
      const left = cells.filter((i) => D[i] >= minR).sort((a, b) => D[b] - D[a]);
      const got = [];
      left.forEach((i) => {
        const c = { x: i % w, y: (i / w) | 0, r: D[i] };
        if (c.r > peak * 0.42 && got.every((g) => Math.hypot(g.x - c.x, g.y - c.y) > (g.r + c.r) * 0.82)) got.push(c);
      });
      if (got.length > 1) got.forEach((c) => found.push({ x0: c.x - c.r, y0: c.y - c.r, bw: c.r * 2, bh: c.r * 2, round: true }));
      else found.push({ x0, y0, bw, bh, round: aspect < 1.3 });
    }
  }
  const list = found
    .map((f) => ({ x: f.x0 / w, y: f.y0 / h, w: f.bw / w, h: f.bh / h, round: f.round, bill: !!f.bill, turn: f.turn || 0 }))
    .filter((f) => f.w < 0.97 || f.h < 0.97);
  const row = median(list.map((f) => f.h)) || 1;
  const mid = (f) => f.y + f.h / 2;
  const rows = [];
  [...list].sort((a, b) => mid(a) - mid(b)).forEach((f) => {
    const r = rows.at(-1);
    if (r && mid(f) - mid(r[0]) < row * 0.6) r.push(f);
    else rows.push([f]);
  });
  return rows.flatMap((r) => r.sort((a, b) => a.x - b.x));
}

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

/** What to tell the person holding the phone, or null when the light is good. */
export function lightingAdvice(m) {
  if (m.glare > 0.09) return "Glare. Tilt the phone or soften the light.";
  if (m.light < 46) return "Too dark. Move toward a window or turn on the torch.";
  return null;
}

/** Cut one piece out of the full-size frame as a JPEG. */
export function crop(source, sw, sh, box, max = box.bill ? 1400 : 900) {
  const pad = box.round ? 0.07 : box.bill ? 0.012 : 0.03;
  let w = box.w * sw * (1 + pad * 2);
  let h = box.h * sh * (1 + pad * 2);
  if (box.round) w = h = Math.max(w, h);
  const cx = (box.x + box.w / 2) * sw;
  const cy = (box.y + box.h / 2) * sh;
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  const x = c.getContext("2d");
  x.imageSmoothingQuality = "high";
  if (box.turn) { // set a crooked note straight
    x.translate(c.width / 2, c.height / 2);
    x.rotate((-box.turn * Math.PI) / 180);
    x.scale(k, k);
    x.drawImage(source, -cx, -cy);
  } else x.drawImage(source, cx - w / 2, cy - h / 2, w, h, 0, 0, c.width, c.height);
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
