import { geoContains, geoEquirectangular, geoOrthographic, geoPath } from "d3-geo";
import { FRAG, HALO_FRAG, HALO_VERT, MAX_IMPACTS, VERT } from "./shaders";
import { BY_ID } from "../data/countries";
import { HIST_BY_ID } from "../data/historical";
import { TEX_H, TEX_W, chord, getWorld, unit } from "./world";

const RAD = Math.PI / 180;
const FIELD_W = 1024;
const FIELD_H = 512;
const GLOW_W = 512;
const GLOW_H = 256;
const MAX_ZOOM = 9;
const ACCENT = "#e6bd70";
const BONE = "239,226,198";
const GILT = "214,176,106";
const FACE = "'Baskervville Variable', 'Iowan Old Style', serif";
// Map lettering as engravers did it: spaced capitals for land, italics for water.
const SEAS = [["North Atlantic", -41, 34], ["South Atlantic", -15, -27], ["Indian Ocean", 79, -22], ["North Pacific", -152, 30], ["South Pacific", -126, -29], ["Philippine Sea", 134, 19], ["Arabian Sea", 64, 14], ["Tasman Sea", 161, -39]];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrapDeg = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
// A spring with no overshoot, squeezed into 0..1: moves at once, arrives softly.
const settle = (t) => (1 - (1 + 8.4 * t) * Math.exp(-8.4 * t)) / 0.99788;
const easeOut = (t) => 1 - (1 - t) ** 3;
const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

// Three box passes ≈ gaussian. Wraps in longitude so nothing seams at the date line.
function blur(src, w, h, r, passes = 3) {
  let a = src;
  let b = new Float32Array(src.length);
  const n = 2 * r + 1;
  for (let k = 0; k < passes; k += 1) {
    for (let y = 0; y < h; y += 1) {
      let s = 0;
      for (let x = -r; x <= r; x += 1) s += a[y * w + ((x + w) % w)];
      for (let x = 0; x < w; x += 1) {
        b[y * w + x] = s / n;
        s += a[y * w + ((x + r + 1) % w)] - a[y * w + ((x - r + w) % w)];
      }
    }
    [a, b] = [b, a === src ? new Float32Array(src.length) : a];
    for (let x = 0; x < w; x += 1) {
      let s = 0;
      for (let y = -r; y <= r; y += 1) s += a[clamp(y, 0, h - 1) * w + x];
      for (let y = 0; y < h; y += 1) {
        b[y * w + x] = s / n;
        s += a[clamp(y + r + 1, 0, h - 1) * w + x] - a[clamp(y - r, 0, h - 1) * w + x];
      }
    }
    [a, b] = [b, a];
  }
  return a;
}

export class GlobeEngine {
  constructor(glCanvas, fxCanvas, { onPick, onReady, reducedMotion = false } = {}) {
    this.glc = glCanvas;
    this.fxc = fxCanvas;
    this.fx = fxCanvas.getContext("2d");
    this.onPick = onPick;
    this.calm = reducedMotion;
    this.world = getWorld();
    this.view = { lon: 14, lat: 28, zoom: 1 };
    this.morph = 0;
    this.layout = { cx: 0, cy: 0, r: 100 };
    this.lit = new Map();
    this.regions = []; // [{ id, held }] historical outlines to draw
    this.past = 0;
    this.impacts = [];
    this.flights = [];
    this.drops = [];
    this.rings = [];
    this.vel = { x: 0, y: 0 };
    this.lastTouch = -1e9;
    this.restAt = 0;
    this.sharp = 0;
    this.selected = null;
    this.interactive = true;
    this.drift = true;
    this.paused = false;
    this.intro = true;
    this.bright = 0;
    this.initGL();
    this.bindInput();
    this.onLost = (e) => { e.preventDefault(); this.gl = null; };
    this.onRestored = () => { this.initGL(); this.paintInto("A"); this.paintInto("B"); };
    glCanvas.addEventListener("webglcontextlost", this.onLost);
    glCanvas.addEventListener("webglcontextrestored", this.onRestored);
    this.frame = this.frame.bind(this);
    this.raf = requestAnimationFrame(this.frame);
    Promise.all([`500 14px ${FACE}`, `italic 500 14px ${FACE}`].map((f) => document.fonts?.load(f))).then(() => { this.dirty = true; }).catch(() => undefined);
    onReady?.(this);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.unbind?.();
    this.glc.removeEventListener("webglcontextlost", this.onLost);
    this.glc.removeEventListener("webglcontextrestored", this.onRestored);
    this.dead = true;
  }

  /* ---------- GL set-up ---------- */

  initGL() {
    const gl = this.glc.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "high-performance" });
    this.gl = gl;
    if (!gl) return;
    const build = (vs, fs) => {
      const p = gl.createProgram();
      [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([type, src]) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      });
      gl.linkProgram(p);
      const u = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < n; i += 1) {
        const { name } = gl.getActiveUniform(p, i);
        u[name.replace("[0]", "")] = gl.getUniformLocation(p, name);
      }
      return { p, u };
    };
    this.prog = build(VERT, FRAG);
    this.halo = build(HALO_VERT, HALO_FRAG);

    const NX = 144;
    const NY = 72;
    const verts = [];
    for (let j = 0; j <= NY; j += 1)
      for (let i = 0; i <= NX; i += 1)
        verts.push(((i / NX) * 2 - 1) * Math.PI, ((j / NY) * 2 - 1) * Math.PI * 0.5);
    const idx = [];
    for (let j = 0; j < NY; j += 1)
      for (let i = 0; i < NX; i += 1) {
        const a = j * (NX + 1) + i;
        idx.push(a, a + 1, a + NX + 1, a + 1, a + NX + 2, a + NX + 1);
      }
    const vao = (data, index) => {
      const v = gl.createVertexArray();
      gl.bindVertexArray(v);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      if (index) {
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
      }
      return v;
    };
    this.sphere = vao(verts, idx);
    this.count = idx.length;
    this.quad = vao([-1, -1, 1, -1, -1, 1, 1, 1]);

    const tex = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return t;
    };
    this.tex = { geo: tex(), field: tex(), A: tex(), B: tex(), glowA: tex(), glowB: tex() };
    this.buildGeo();
    this.paintInto("A");
    this.paintInto("B");
  }

  buildGeo() {
    const { gl } = this;
    const c = canvas(TEX_W, TEX_H);
    const x = c.getContext("2d");
    x.fillStyle = "#000";
    x.fillRect(0, 0, TEX_W, TEX_H);
    x.fillStyle = "#f00";
    x.fill(this.world.landPath);
    x.globalCompositeOperation = "lighter";
    x.strokeStyle = "#0f0";
    x.lineWidth = 1.5;
    x.stroke(this.world.bordersPath);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.geo);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);

    const s = canvas(FIELD_W, FIELD_H);
    const y = s.getContext("2d", { willReadFrequently: true });
    y.drawImage(c, 0, 0, FIELD_W, FIELD_H);
    c.width = 0;
    y.setTransform(FIELD_W / TEX_W, 0, 0, FIELD_H / TEX_H, 0, 0);
    y.globalCompositeOperation = "lighter";
    y.strokeStyle = "#0f0";
    y.lineWidth = 7;
    y.stroke(this.world.bordersPath);
    const px = y.getImageData(0, 0, FIELD_W, FIELD_H).data;
    const land = new Float32Array(FIELD_W * FIELD_H);
    const edge = new Float32Array(FIELD_W * FIELD_H);
    for (let i = 0; i < land.length; i += 1) {
      land[i] = px[i * 4] / 255;
      edge[i] = px[i * 4 + 1] / 255;
    }
    const bl = blur(land, FIELD_W, FIELD_H, 5);
    const be = blur(edge, FIELD_W, FIELD_H, 1);
    const out = new Float32Array(land.length * 2);
    for (let i = 0; i < land.length; i += 1) {
      out[i * 2] = bl[i];
      out[i * 2 + 1] = be[i];
    }
    gl.bindTexture(gl.TEXTURE_2D, this.tex.field);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, FIELD_W, FIELD_H, 0, gl.RG, gl.FLOAT, out);
  }

  /** Paint every lit country into layer "A" (what is dry) or "B" (what is being poured). */
  paintInto(slot) {
    const { gl } = this;
    if (!gl) return;
    this.pc ||= canvas(TEX_W, TEX_H);
    const x = this.pc.getContext("2d");
    x.fillStyle = "#000";
    x.fillRect(0, 0, TEX_W, TEX_H);
    if (!this.hatch) {
      const h = canvas(14, 14);
      const q = h.getContext("2d");
      q.strokeStyle = "rgba(244,226,180,.62)";
      q.lineWidth = 2.6;
      q.beginPath();
      [-14, 0, 14].forEach((o) => { q.moveTo(o - 2, 16); q.lineTo(o + 16, -2); });
      q.stroke();
      this.hatch = x.createPattern(h, "repeat");
    }
    this.lc ||= canvas(GLOW_W, GLOW_H);
    const l = this.lc.getContext("2d", { willReadFrequently: true });
    const read = (draw) => {
      l.setTransform(1, 0, 0, 1, 0, 0);
      l.fillStyle = "#000";
      l.fillRect(0, 0, GLOW_W, GLOW_H);
      l.setTransform(GLOW_W / TEX_W, 0, 0, GLOW_H / TEX_H, 0, 0);
      shapes.forEach(draw);
      return l.getImageData(0, 0, GLOW_W, GLOW_H).data;
    };
    const shapes = [];
    this.lit.forEach((s, id) => {
      const p = this.world.places.get(id);
      if (p?.path) shapes.push({ path: p.path, hex: s.hex || p.pigment.hex, hatch: s.historical });
    });
    this.regions.forEach((q) => {
      const r = this.world.regions.get(q.id);
      if (this.wasPast && q.held && r.path) shapes.push({ path: r.path, hex: r.hex });
    });
    shapes.forEach((s) => {
      x.fillStyle = s.hex;
      x.fill(s.path);
      if (s.hatch) {
        x.fillStyle = this.hatch;
        x.fill(s.path);
      }
    });
    const level = read((p) => {
      l.fillStyle = l.strokeStyle = "#757575";
      l.lineWidth = 9;
      l.stroke(p.path);
      l.fill(p.path);
    }).slice();
    const lamp = read((p) => {
      l.globalAlpha = 0.45;
      l.fillStyle = p.hex;
      l.fill(p.path);
      l.globalAlpha = 1;
    });
    const n = GLOW_W * GLOW_H;
    const chans = [0, 1, 2].map((c) => {
      const f = new Float32Array(n);
      for (let i = 0; i < n; i += 1) f[i] = lamp[i * 4 + c];
      return blur(f, GLOW_W, GLOW_H, 3, 2);
    });
    const out = new Uint8Array(n * 4);
    for (let i = 0; i < n; i += 1) {
      out[i * 4] = chans[0][i];
      out[i * 4 + 1] = chans[1][i];
      out[i * 4 + 2] = chans[2][i];
      out[i * 4 + 3] = level[i * 4];
    }
    gl.bindTexture(gl.TEXTURE_2D, this.tex[slot]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, this.pc);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[`glow${slot}`]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, GLOW_W, GLOW_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, out);
    this.dirty = true;
  }

  /* ---------- public controls ---------- */

  resize(w, h) {
    this.w = w;
    this.h = h;
    const dpr = window.devicePixelRatio || 1;
    this.gd = Math.min(dpr, 2);
    this.fd = Math.min(dpr, 3);
    this.glc.width = Math.round(w * this.gd);
    this.glc.height = Math.round(h * this.gd);
    this.fxc.width = Math.round(w * this.fd);
    this.fxc.height = Math.round(h * this.fd);
    this.dirty = true;
  }

  setLayout(l, animate = true) {
    if (!animate || !this.laidOut) {
      this.layout = { ...l };
      this.layoutTween = null;
      this.laidOut = true;
    } else {
      this.layoutTween = { from: { ...this.layout }, to: l, t0: performance.now() };
    }
    this.dirty = true;
  }

  /**
   * lit: Map(countryId → { historical, hex }), regions: [{ id, held }] for the outlines, past: which map this is,
   * key: changes when the map itself changes (another year), so the new one can wash in.
   */
  setMap({ lit, regions, past, key }) {
    const turned = this.mapKey !== undefined && this.mapKey !== key;
    this.mapKey = key;
    this.lit = lit;
    this.regions = regions;
    this.wasPast = past;
    if (turned && !this.intro) {
      this.impacts = [];
      this.paintInto("B");
      if (this.calm) this.paintInto("A");
      else this.addImpact(unit(this.view.lon, this.view.lat), 1.25, 1300);
      return;
    }
    if (this.intro) {
      if (!lit.size) return;
      this.intro = false;
      this.paintInto("B");
      if (this.calm) this.paintInto("A");
      else this.addImpact(unit(this.view.lon, this.view.lat), 1.25, 3400, 250);
      return;
    }
    if (this.flights.length) return; // the landing will pour it
    this.paintInto(this.impacts.length ? "B" : "A");
  }

  addImpact(c, r, ms, delay = 0) {
    if (this.impacts.length >= MAX_IMPACTS) this.impacts.shift();
    this.impacts.push({ c, r, ms, t0: performance.now() + delay });
  }

  setFlat(flat) {
    this.morphTween = { from: this.morph, to: flat ? 1 : 0, t0: performance.now() };
    this.lastTouch = performance.now();
  }

  /** key: "country:276", "historical:yugoslavia" or null */
  select(key) {
    const [type, id] = (key || "").split(":");
    const w = this.world;
    this.region = type === "historical" ? w.regions.get(id) : null;
    this.selected = type === "country" ? Number(id) : null;
    this.dirty = true;
  }

  flyTo(lon, lat, zoom = this.view.zoom, ms = 900) {
    this.vel.x = this.vel.y = 0;
    const from = { ...this.view };
    const to = { lon: from.lon + wrapDeg(lon - from.lon), lat: clamp(lat, -80, 80), zoom: clamp(zoom, 0.8, MAX_ZOOM) };
    this.viewTween = { from, to, t0: performance.now(), ms: this.calm ? 1 : ms };
    this.lastTouch = performance.now();
  }

  zoomFor(id) {
    const p = this.world.places.get(id);
    return p ? clamp(0.5 / Math.max(p.mainR, 0.02), 1.05, 7) : 1;
  }

  focus(id, scale = 1) {
    const r = this.region;
    if (r) { this.flyTo(r.lon, r.lat, clamp(0.55 / r.R, 1, 6) * scale); return; }
    const p = this.world.places.get(id);
    if (p) this.flyTo(p.lon, p.lat, Math.max(1, this.zoomFor(id) * scale));
  }

  /** The payoff: a point of light flies from the screen to a country, bursts, and paint runs to its borders. */
  deposit({ ids, home, from, region }) {
    const place = this.world.places.get(home ?? ids[0]);
    if (!place) return Promise.resolve();
    const past = this.world.regions.get(region);
    const p = past ? { lon: past.lon, lat: past.lat, mainR: place.mainR, fullR: past.R, pigment: past } : place;
    const c = unit(p.lon, p.lat);
    const r = past ? past.R : Math.min(
      1.3,
      Math.max(...ids.map((id) => {
        const q = this.world.places.get(id);
        return q ? chord(c, unit(q.lon, q.lat)) + q.mainR : 0.02;
      }), 0.02)
    );
    const reach = ids.length > 1 ? r : Math.min(p.fullR, 1.3);
    this.flyTo(p.lon, p.lat, clamp(0.3 / Math.max(r, 0.03), 1, 5.5), 850);
    return new Promise((done) => {
      this.flights.push({
        p, c, r: Math.max(reach, 0.02), t0: performance.now(), ms: this.calm ? 1 : 900,
        from: from || { x: this.w / 2, y: this.h }, trail: [], done,
      });
    });
  }

  land(f) {
    const at = this.project(f.p.lon, f.p.lat);
    this.paintInto("B");
    this.addImpact(f.c, f.r, this.calm ? 1 : 1500 + f.r * 1100);
    this.bright = 1;
    const now = performance.now();
    const size = clamp(f.p.mainR * this.R, 16, 120);
    this.rings.push({ p: f.p, t0: now, ms: 1200, size: size * 1.9 }, { p: f.p, t0: now + 170, ms: 1300, size: size * 2.7 });
    if (!this.calm) {
      for (let i = 0; i < 34; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const v = 40 + Math.random() * 190;
        this.drops.push({
          x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90,
          s: 1.2 + Math.random() ** 3 * 6, t0: now, ms: 500 + Math.random() * 600,
          hex: i % 4 ? f.p.pigment.hex : ACCENT,
        });
      }
    }
    f.done();
  }

  /* ---------- projection ---------- */

  get R() {
    return this.layout.r * this.view.zoom;
  }

  project(lon, lat) {
    const dl = wrapDeg(lon - this.view.lon) * RAD;
    const f = lat * RAD;
    const f0 = this.view.lat * RAD;
    const c = Math.cos(f);
    const m = this.morph;
    const x = c * Math.sin(dl) * (1 - m) + dl * m;
    const y = (Math.cos(f0) * Math.sin(f) - Math.sin(f0) * c * Math.cos(dl)) * (1 - m) + (f - f0) * m;
    const z = Math.sin(f0) * Math.sin(f) + Math.cos(f0) * c * Math.cos(dl);
    return { x: this.layout.cx + x * this.R, y: this.layout.cy - y * this.R, z: m > 0.5 ? 1 : z };
  }

  invert(px, py) {
    const x = (px - this.layout.cx) / this.R;
    const y = (this.layout.cy - py) / this.R;
    const f0 = this.view.lat * RAD;
    if (this.morph > 0.5) {
      const lat = y / RAD + this.view.lat;
      return Math.abs(lat) > 90 || Math.abs(x) > Math.PI ? null : [wrapDeg(x / RAD + this.view.lon), lat];
    }
    const rho = Math.hypot(x, y);
    if (rho > 1) return null;
    const z = Math.sqrt(1 - rho * rho);
    const lat = Math.asin(clamp(y * Math.cos(f0) + z * Math.sin(f0), -1, 1));
    const lon = Math.atan2(x, z * Math.cos(f0) - y * Math.sin(f0));
    return [wrapDeg(lon / RAD + this.view.lon), lat / RAD];
  }

  showsMarker(p) {
    return p.tiny && (this.lit.has(p.id) || this.view.zoom > 1.9 || this.selected === p.id);
  }

  pick(px, py) {
    let best = null;
    this.world.places.forEach((p) => {
      if (!this.showsMarker(p)) return;
      const s = this.project(p.lon, p.lat);
      const d = Math.hypot(s.x - px, s.y - py);
      if (s.z > 0 && d < 20 && (!best || d < best.d)) best = { d, id: p.id };
    });
    if (best) return this.keyFor(best.id);
    const ll = this.invert(px, py);
    if (!ll) return null;
    if (this.wasPast) {
      const cut = this.regions.map((q) => this.world.regions.get(q.id)).find((r) => r.shape && geoContains(r.shape, ll));
      if (cut) return `historical:${cut.id}`;
    }
    for (const p of this.world.places.values())
      if (p.id > 0 && p.features.some((f) => geoContains(f, ll))) return this.keyFor(p.id);
    // A near miss on a small country beats nothing.
    this.world.places.forEach((p) => {
      if (p.id <= 0 || p.mainR > 0.05) return;
      const s = this.project(p.lon, p.lat);
      const d = Math.hypot(s.x - px, s.y - py);
      if (s.z > 0 && d < 16 && (!best || d < best.d)) best = { d, id: p.id };
    });
    return best ? this.keyFor(best.id) : null;
  }

  /** On a map of the past, a tap means the state that held the land then. */
  keyFor(id) {
    const r = this.wasPast && this.regions.map((q) => this.world.regions.get(q.id)).find((q) => !q.shape && q.ids.includes(id));
    return r ? `historical:${r.id}` : `country:${id}`;
  }

  /* ---------- touch ---------- */

  bindInput() {
    const el = this.fxc;
    const pts = new Map();
    let moved = 0;
    let gap = 0;
    let last = 0;
    let tapAt = 0;
    const local = (e) => {
      const b = el.getBoundingClientRect();
      return { x: e.clientX - b.left, y: e.clientY - b.top };
    };
    const zoomAt = (k, x, y) => {
      const before = this.invert(x, y);
      this.view.zoom = clamp(this.view.zoom * k, 0.8, MAX_ZOOM);
      const after = this.invert(x, y);
      if (before && after) {
        this.view.lon += wrapDeg(before[0] - after[0]);
        this.view.lat = clamp(this.view.lat + before[1] - after[1], -85, 85);
      }
    };
    const down = (e) => {
      if (!this.interactive) return;
      try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      pts.set(e.pointerId, local(e));
      this.viewTween = null;
      this.vel.x = this.vel.y = 0;
      this.lastTouch = performance.now();
      if (pts.size === 1) moved = 0;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        gap = Math.hypot(a.x - b.x, a.y - b.y);
        moved = 99;
      }
      last = performance.now();
    };
    const move = (e) => {
      const prev = pts.get(e.pointerId);
      if (!prev) return;
      const p = local(e);
      const dx = (p.x - prev.x) / pts.size;
      const dy = (p.y - prev.y) / pts.size;
      moved += Math.hypot(dx, dy);
      pts.set(e.pointerId, p);
      const k = 1 / (this.R * RAD);
      const squash = this.morph > 0.5 ? 1 : Math.max(0.35, Math.cos(this.view.lat * RAD));
      this.view.lon -= (dx * k) / squash;
      this.view.lat = clamp(this.view.lat + dy * k, -85, 85);
      const now = performance.now();
      const dt = Math.max(8, now - last) / 1000;
      last = now;
      this.vel.x = this.vel.x * 0.6 + ((-dx * k) / squash / dt) * 0.4;
      this.vel.y = this.vel.y * 0.6 + ((dy * k) / dt) * 0.4;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const g = Math.hypot(a.x - b.x, a.y - b.y);
        zoomAt(g / gap, (a.x + b.x) / 2, (a.y + b.y) / 2);
        gap = g;
        this.vel.x = this.vel.y = 0;
      }
      this.lastTouch = now;
      this.dirty = true;
    };
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      const p = pts.get(e.pointerId);
      pts.delete(e.pointerId);
      const now = performance.now();
      if (now - last > 90) this.vel.x = this.vel.y = 0;
      this.lastTouch = now;
      if (!pts.size && this.view.zoom < 0.98) this.flyTo(this.view.lon, this.view.lat, 1, 520); // pinched too far: ease back
      if (moved > 7 || e.type === "pointercancel") return;
      this.vel.x = this.vel.y = 0;
      if (now - tapAt < 280) {
        tapAt = 0;
        const ll = this.invert(p.x, p.y);
        if (ll) this.flyTo(ll[0], ll[1], this.view.zoom * 2, 450);
        return;
      }
      tapAt = now;
      const id = this.pick(p.x, p.y);
      this.rings.push({ x: p.x, y: p.y, t0: now, ms: 520, size: 34 });
      if (id) this.onPick?.(id);
      this.dirty = true;
    };
    const wheel = (e) => {
      if (!this.interactive) return;
      e.preventDefault();
      const p = local(e);
      zoomAt(Math.exp(-e.deltaY * 0.0016), p.x, p.y);
      this.viewTween = null;
      this.lastTouch = performance.now();
      this.dirty = true;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    this.held = pts;
    this.unbind = () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
    };
  }

  /* ---------- frame loop ---------- */

  frame(now) {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (now - (this.prev || now)) / 1000);
    this.prev = now;
    if (this.paused || !this.w) return;
    let busy = this.dirty;

    if (this.layoutTween) {
      const { from, to, t0 } = this.layoutTween;
      const t = clamp((now - t0) / (this.calm ? 1 : 760), 0, 1);
      const k = settle(t);
      ["cx", "cy", "r"].forEach((q) => { this.layout[q] = from[q] + (to[q] - from[q]) * k; });
      if (t === 1) this.layoutTween = null;
      busy = true;
    }
    if (this.morphTween) {
      const { from, to, t0 } = this.morphTween;
      const t = clamp((now - t0) / (this.calm ? 1 : 1100), 0, 1);
      this.morph = from + (to - from) * ease(t);
      if (t === 1) this.morphTween = null;
      busy = true;
    }
    if (this.viewTween) {
      const { from, to, t0, ms } = this.viewTween;
      const t = clamp((now - t0) / ms, 0, 1);
      const k = settle(t);
      this.view.lon = from.lon + (to.lon - from.lon) * k;
      this.view.lat = from.lat + (to.lat - from.lat) * k;
      this.view.zoom = from.zoom * (to.zoom / from.zoom) ** k;
      if (t === 1) this.viewTween = null;
      this.lastTouch = now;
      busy = true;
    } else if (!this.held.size) {
      if (Math.abs(this.vel.x) + Math.abs(this.vel.y) > 0.4) {
        this.view.lon += this.vel.x * dt;
        this.view.lat = clamp(this.view.lat + this.vel.y * dt, -85, 85);
        const k = Math.exp(-dt * 2.4);
        this.vel.x *= k;
        this.vel.y *= k;
        this.lastTouch = now;
        busy = true;
      } else if (this.drift && !this.calm && this.morph < 0.01 && this.view.zoom < 1.3 && now - this.lastTouch > 3500) {
        this.view.lon += dt * 3.2 * clamp((now - this.lastTouch - 3500) / 1500, 0, 1);
        busy = true;
      }
    }
    this.view.lon = wrapDeg(this.view.lon);

    const landed = this.flights.filter((f) => now - f.t0 >= f.ms);
    if (landed.length) {
      this.flights = this.flights.filter((f) => now - f.t0 < f.ms);
      landed.forEach((f) => this.land(f));
    }

    const running = this.impacts.length;
    if (running && this.impacts.every((i) => now > i.t0 + i.ms)) {
      // Dry: what was poured becomes the base coat.
      this.impacts = [];
      if (this.gl) {
        [this.tex.A, this.tex.B] = [this.tex.B, this.tex.A];
        [this.tex.glowA, this.tex.glowB] = [this.tex.glowB, this.tex.glowA];
      }
      busy = true;
    }
    const want01 = this.wasPast ? 1 : 0;
    if (this.past !== want01) {
      this.past = this.calm ? want01 : clamp(this.past + Math.sign(want01 - this.past) * dt * 1.6, 0, 1);
      busy = true;
    }
    this.bright *= Math.exp(-dt * 1.6);
    if (this.bright < 0.01) this.bright = 0;
    if (running || this.bright || this.flights.length || this.drops.length || this.rings.length) busy = true;

    const moving = this.viewTween || this.held.size || this.morphTween || this.layoutTween ||
      Math.abs(this.vel.x) + Math.abs(this.vel.y) > 0.4;
    if (moving) this.restAt = now;
    const want = !moving && now - this.restAt > 120 && this.view.zoom > 1.35 ? 1 : 0;
    if (this.sharp !== want) {
      this.sharp = want ? Math.min(1, this.sharp + dt * 5) : 0;
      busy = true;
    }

    if (!busy) return;
    this.dirty = false;
    this.drawGL(now);
    this.drawFX(now, dt);
  }

  drawGL(now) {
    const { gl } = this;
    if (!gl) return;
    const { w, h } = this;
    gl.viewport(0, 0, this.glc.width, this.glc.height);
    gl.clearColor(0.0784, 0.0627, 0.0471, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const off = [(this.layout.cx / w) * 2 - 1, 1 - (this.layout.cy / h) * 2];
    const sc = [(this.R / w) * 2, (this.R / h) * 2];

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.halo.p);
    gl.uniform2fv(this.halo.u.uOffset, off);
    gl.uniform2fv(this.halo.u.uScale, sc);
    gl.uniform1f(this.halo.u.uMorph, this.morph);
    gl.uniform1f(this.halo.u.uLit, Math.min(1, this.lit.size / 60 + this.bright * 0.6));
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    const { u } = this.prog;
    gl.useProgram(this.prog.p);
    [["uGeo", "geo"], ["uField", "field"], ["uPaintA", "A"], ["uPaintB", "B"], ["uGlowA", "glowA"], ["uGlowB", "glowB"]].forEach(
      ([name, t], i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, this.tex[t]);
        gl.uniform1i(u[name], i);
      }
    );
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(u.uCentre, this.view.lon * RAD, this.view.lat * RAD);
    gl.uniform2fv(u.uOffset, off);
    gl.uniform2fv(u.uScale, sc);
    gl.uniform1f(u.uMorph, this.morph);
    gl.uniform1f(u.uTime, (now / 1000) % 1000);
    gl.uniform1f(u.uBright, this.bright);
    gl.uniform1f(u.uPast, this.past);
    gl.uniform1f(u.uPxRad, this.R * this.gd);
    const live = this.impacts.filter((i) => now >= i.t0);
    gl.uniform1i(u.uCount, live.length);
    if (live.length) {
      gl.uniform4fv(u.uImpact, live.flatMap((i) => [...i.c, i.r]));
      gl.uniform2fv(u.uProg, live.flatMap((i) => {
        const t = clamp((now - i.t0) / i.ms, 0, 1);
        return [easeOut(t) * 1.02, 1 - t * t];
      }));
    }
    gl.bindVertexArray(this.sphere);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
  }

  drawFX(now, dt) {
    const x = this.fx;
    const { cx, cy } = this.layout;
    const { R } = this;
    x.setTransform(this.fd, 0, 0, this.fd, 0, 0);
    x.clearRect(0, 0, this.w, this.h);

    // Graduated meridian ring: turns with the globe.
    const ring = (1 - this.morph) * clamp(1.6 - this.view.zoom, 0, 0.6) * 1.67;
    if (ring > 0.01) {
      // The chequered margin of an engraved map, bent into a brass ring. Dark and light change every five degrees.
      const r0 = R + 8;
      const arc = (r, width, alpha, from = 0, to = 7) => {
        x.beginPath();
        x.arc(cx, cy, r, from, to);
        x.lineWidth = width;
        x.strokeStyle = `rgba(${GILT},${alpha * ring})`;
        x.stroke();
      };
      arc(r0, 0.8, 0.6);
      arc(r0 + 5, 0.8, 0.6);
      arc(r0 + 15, 1.6, 0.42);
      for (let d = 0; d < 360; d += 5) {
        const at = (d - this.view.lon - 90) * RAD;
        if (d % 10 === 0) arc(r0 + 2.5, 3.2, 0.72, at, at + 5 * RAD);
        const l = d % 30 === 0 ? 10 : d % 15 === 0 ? 6 : 3;
        x.beginPath();
        x.moveTo(cx + Math.cos(at) * (r0 + 5), cy + Math.sin(at) * (r0 + 5));
        x.lineTo(cx + Math.cos(at) * (r0 + 5 + l), cy + Math.sin(at) * (r0 + 5 + l));
        x.lineWidth = 0.9;
        x.strokeStyle = `rgba(${GILT},${(d % 30 === 0 ? 0.8 : 0.42) * ring})`;
        x.stroke();
      }
    }
    if (this.morph > 0.6) {
      // Unrolled, the same margin runs along the top and foot of the sheet.
      const show = (this.morph - 0.6) * 2.5;
      [90, -90].forEach((lat) => {
        const y = this.project(this.view.lon, lat).y - (lat > 0 ? 8 : 0);
        if (y < -10 || y > this.h + 10) return;
        x.strokeStyle = `rgba(${GILT},${0.6 * show})`;
        x.lineWidth = 0.8;
        x.strokeRect(-2, y, this.w + 4, 8);
        x.fillStyle = `rgba(${GILT},${0.7 * show})`;
        const step = 10 * RAD * R;
        const first = ((((cx - this.view.lon * RAD * R) % (step * 2)) + step * 2) % (step * 2)) - step * 2;
        for (let q = first; q < this.w; q += step * 2) x.fillRect(q, y + 2.2, step, 3.6);
      });
    }

    const proj = this.morph < 0.01
      ? geoOrthographic().rotate([-this.view.lon, -this.view.lat]).scale(R).translate([cx, cy]).clipAngle(90)
      : this.morph > 0.99
        ? geoEquirectangular().rotate([-this.view.lon, 0]).scale(R).translate([cx, cy + this.view.lat * RAD * R])
        : null;
    if (proj) {
      proj.clipExtent?.([[-20, -20], [this.w + 20, this.h + 20]]);
      const path = geoPath(proj, x);
      if (!this.gl) this.drawWithoutGL(x, path);
      if (this.sharp > 0) {
        x.beginPath();
        path(this.world.borders);
        x.strokeStyle = `rgba(44,24,12,${0.8 * this.sharp * (1 - this.past * 0.65)})`;
        x.lineWidth = 1.1;
        x.stroke();
      }
      // Bold outlines, so a historical state reads as one thing. Coarse while the map moves, exact at rest.
      const exact = this.sharp > 0;
      x.lineJoin = "round";
      [...this.regions].sort((a, b) => a.held - b.held).forEach((q) => {
        const r = this.world.regions.get(q.id);
        x.beginPath();
        path(exact ? r.outline : r.coarse);
        if (q.held) { x.strokeStyle = "rgba(20,13,5,.8)"; x.lineWidth = this.wasPast ? 5.4 : 4; x.stroke(); }
        x.strokeStyle = q.held ? "#f0d79b" : "rgba(200,178,136,.6)";
        x.lineWidth = q.held ? (this.wasPast ? 2.8 : 1.9) : 1.3;
        x.stroke();
      });
      if (this.selected || this.region) {
        const p = this.world.places.get(this.selected);
        x.beginPath();
        if (this.region) path(exact ? this.region.outline : this.region.coarse);
        p?.features.forEach((f) => path(f));
        x.lineJoin = "round";
        x.strokeStyle = "rgba(230,189,112,.26)";
        x.lineWidth = this.region ? 9 : 6;
        x.stroke();
        x.strokeStyle = ACCENT;
        x.lineWidth = this.region ? 3.4 : 1.6;
        x.stroke();
      }
    }

    this.drawNames(x);

    // Small countries: a lozenge that stays the same size at any scale.
    this.world.places.forEach((p) => {
      if (!this.showsMarker(p) || (p.mainR * R > 16 && this.selected !== p.id)) return;
      const s = this.project(p.lon, p.lat);
      if (s.z < 0.12 || s.x < -20 || s.y < -20 || s.x > this.w + 20 || s.y > this.h + 20) return;
      const on = this.lit.get(p.id);
      const q = on ? 5.2 : 2.4;
      const hex = on?.hex || p.pigment.hex;
      const box = (k) => {
        x.beginPath();
        x.moveTo(s.x, s.y - k);
        x.lineTo(s.x + k, s.y);
        x.lineTo(s.x, s.y + k);
        x.lineTo(s.x - k, s.y);
        x.closePath();
      };
      if (on) {
        const g = x.createRadialGradient(s.x, s.y, 0, s.x, s.y, q * 3.6);
        g.addColorStop(0, `${hex}cc`);
        g.addColorStop(1, `${hex}00`);
        x.fillStyle = g;
        x.fillRect(s.x - q * 4, s.y - q * 4, q * 8, q * 8);
      }
      box(q);
      x.fillStyle = on ? hex : "rgba(28,21,14,.85)";
      x.fill();
      x.strokeStyle = on ? "rgba(255,236,196,.95)" : `rgba(${BONE},.4)`;
      x.lineWidth = 1;
      x.stroke();
    });

    // Paint that is in the air.
    this.rings = this.rings.filter((r) => now < r.t0 + r.ms);
    this.rings.forEach((r) => {
      const t = clamp((now - r.t0) / r.ms, 0, 1);
      if (now < r.t0) return;
      const s = r.p ? this.project(r.p.lon, r.p.lat) : { x: r.x, y: r.y, z: 1 };
      if (s.z < 0) return;
      x.beginPath();
      x.arc(s.x, s.y, 4 + r.size * easeOut(t), 0, 7);
      x.strokeStyle = `rgba(240,205,136,${(1 - t) * (r.p ? 0.85 : 0.5)})`;
      x.lineWidth = (r.p ? 3 : 1.5) * (1 - t) + 0.4;
      x.stroke();
    });
    this.drops = this.drops.filter((d) => now < d.t0 + d.ms);
    this.drops.forEach((d) => {
      const t = (now - d.t0) / d.ms;
      d.vy += 520 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      x.globalAlpha = 1 - t * t;
      x.fillStyle = d.hex;
      const sp = Math.hypot(d.vx, d.vy);
      x.save();
      x.translate(d.x, d.y);
      x.rotate(Math.atan2(d.vy, d.vx));
      x.beginPath();
      x.ellipse(0, 0, d.s * (1 + sp / 260), d.s * (1 - t * 0.4), 0, 0, 7);
      x.fill();
      x.restore();
    });
    x.globalAlpha = 1;
    this.flights.forEach((f) => {
      const t = clamp((now - f.t0) / f.ms, 0, 1);
      const k = t * t * (3 - 2 * t);
      const to = this.project(f.p.lon, f.p.lat);
      const mx = (f.from.x + to.x) / 2 + (to.y - f.from.y) * 0.28;
      const my = Math.min(f.from.y, to.y) + Math.abs(to.y - f.from.y) * 0.25 - 40;
      const px = (1 - k) ** 2 * f.from.x + 2 * (1 - k) * k * mx + k * k * to.x;
      const py = (1 - k) ** 2 * f.from.y + 2 * (1 - k) * k * my + k * k * to.y;
      f.trail.push([px, py]);
      if (f.trail.length > 22) f.trail.shift();
      x.globalCompositeOperation = "lighter";
      f.trail.forEach(([a, b], i) => {
        const q = i / f.trail.length;
        x.beginPath();
        x.arc(a, b, 1 + q * 7, 0, 7);
        x.fillStyle = `rgba(255,${150 + q * 60},${40 + q * 80},${q * 0.16})`;
        x.fill();
      });
      const g = x.createRadialGradient(px, py, 0, px, py, 26);
      g.addColorStop(0, "rgba(255,244,214,1)");
      g.addColorStop(0.18, "rgba(255,196,82,.95)");
      g.addColorStop(1, "rgba(255,140,20,0)");
      x.fillStyle = g;
      x.fillRect(px - 26, py - 26, 52, 52);
      x.globalCompositeOperation = "source-over";
    });
  }

  /** Lettering that lies on the surface: every letter is set along its parallel and leans with the globe. */
  drawNames(x) {
    if (this.morph > 0.01 && this.morph < 0.99) return;
    const { R } = this;
    const flat = this.morph > 0.5;
    const write = (text, lon, lat, size, gap, colour, italic, alpha = 1) => {
      const c = Math.max(0.2, Math.cos(lat * RAD));
      const mid = this.project(lon, lat);
      if (mid.z < 0.2 || mid.x < -160 || mid.x > this.w + 160 || mid.y < -40 || mid.y > this.h + 40) return;
      x.font = `${italic ? "italic " : ""}500 ${size}px ${FACE}`;
      const wide = [...text].map((q) => x.measureText(q).width + gap);
      const perPx = 1 / (R * RAD * c);
      let at = lon - ((wide.reduce((a, b) => a + b, 0) - gap) / 2) * perPx;
      x.fillStyle = colour;
      [...text].forEach((q, i) => {
        const l = at + (wide[i] - gap) * 0.5 * perPx;
        at += wide[i] * perPx;
        const p = this.project(l, lat);
        if (p.z < 0.16) return;
        const e = this.project(l + 0.5, lat);
        const n = this.project(l, lat + 0.5);
        const k = 1 / (0.5 * RAD * R);
        x.save();
        x.transform(((e.x - p.x) * k) / c, ((e.y - p.y) * k) / c, (p.x - n.x) * k, (p.y - n.y) * k, p.x, p.y);
        x.globalAlpha = alpha * (flat ? 1 : clamp((p.z - 0.16) * 3, 0, 1));
        x.fillText(q, 0, 0);
        x.restore();
      });
    };
    x.save();
    x.textAlign = "center";
    x.textBaseline = "middle";
    const sea = clamp(R * 0.072, 9, 21);
    if (R > 120) SEAS.forEach(([name, lon, lat], i) => { if (i < 5 || R > 330) write(name, lon, lat, i < 5 ? sea : sea * 0.7, sea * 0.24, `rgb(${GILT})`, true, 0.66); });
    const inkOn = (hex) => { // dark ink on pale washes, vellum on deep ones
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      return r * 0.3 + g * 0.59 + b * 0.11 < 112 ? "#f8ecd0" : "#24120a";
    };
    const land = (name, p, hex) => {
      const room = Math.min(p.mainR * R * 1.35, 230);
      const size = Math.min(17, room / (name.length * 0.98));
      if (size >= 8.5) write(name.toUpperCase(), p.lon, p.lat, size, size * 0.2, hex ? inkOn(hex) : `rgb(${BONE})`, false, hex ? 0.9 : 0.42);
    };
    if (this.wasPast) {
      this.regions.forEach((q) => {
        const r = this.world.regions.get(q.id);
        const h = HIST_BY_ID.get(q.id);
        land(h.name, { lon: r.lon, lat: r.lat, mainR: r.shape ? r.R : this.world.places.get(h.home).mainR }, q.held && r.hex);
      });
    } else {
      this.world.places.forEach((p) => {
        const on = this.lit.get(p.id);
        if (p.id > 0 && BY_ID.has(p.id) && p.mainR * R > 34 && (on || this.view.zoom > 1.6)) land(BY_ID.get(p.id).name, p, on && (on.hex || p.pigment.hex));
      });
    }
    x.restore();
  }

  // Very old browsers only: plain coloured map, everything else still works.
  drawWithoutGL(x, path) {
    x.fillStyle = "#0f1a24";
    x.beginPath();
    path({ type: "Sphere" });
    x.fill();
    this.world.places.forEach((p) => {
      x.beginPath();
      p.features.forEach((f) => path(f));
      x.fillStyle = this.lit.has(p.id) ? this.lit.get(p.id).hex || p.pigment.hex : "#262018";
      x.fill();
    });
  }
}
