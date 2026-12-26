import { FIGHTERS } from "../game/data.js";
import { stickerCanvas } from "../lib/sprites.js";
import { play } from "../lib/audio.js";

const GROW = [0.72, 0.86, 1, 1.13, 1.28]; // higher forms stand bigger
const GLOW = [null, null, null, "255,240,170", "255,190,40"];
const PERK = { shield: "🛡️", skull: "💀" };
const INK = "#1c1440";
const out = (t) => 1 - (1 - t) ** 3;
const inn = (t) => t * t * t;
const backOut = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const FONT = '"Bagel Fat One", system-ui, sans-serif';

/** Draws a fight script on a canvas. `mine` is the side shown on the left. */
export default class BattleView {
  constructor(canvas, fight, mine, onEnd) {
    Object.assign(this, { canvas, fight, mine, onEnd, speed: 1, now: 0, tweens: [], bits: [], texts: [], stop: 0, shake: 0, dead: false });
    this.g = canvas.getContext("2d");
    this.calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.units = new Map();
    this.lines = [[], []];
    fight.opening.forEach((l, s) => l.forEach((u) => { const v = this.make(u); this.lines[s].push(v); }));
    this.resize = this.resize.bind(this);
    this.ro = new ResizeObserver(this.resize);
    this.ro.observe(canvas);
    this.resize();
    this.units.forEach((u) => { const p = this.spot(u); u.x = p.x + (this.left(u) ? -this.W * 0.6 : this.W * 0.6); u.y = p.y; u.size = p.size; });
    this.last = performance.now();
    this.frame = this.frame.bind(this);
    this.raf = requestAnimationFrame(this.frame);
    this.run();
  }

  destroy() { this.dead = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); }
  left(u) { return u.side === this.mine; }
  make(u) {
    const v = { ...u, e: FIGHTERS[u.id].e, tier: FIGHTERS[u.id].tier, x: 0, y: 0, size: 60, ox: 0, oy: 0, rot: 0, sx: 1, sy: 1, pop: 1, flash: 0, phase: Math.random() * 6 };
    this.units.set(u.uid, v);
    return v;
  }
  resize() {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width) return;
    const d = Math.min(2, window.devicePixelRatio || 1);
    this.W = r.width; this.H = r.height; this.d = d;
    this.canvas.width = Math.round(r.width * d); this.canvas.height = Math.round(r.height * d);
  }
  spot(u) {
    const i = Math.max(0, this.lines[u.side].indexOf(u));
    const dir = this.left(u) ? -1 : 1;
    const { W, H } = this;
    if (W < 700) { // tall screen: each line curls down towards you
      const k = Math.min(W / 390, H / 620);
      const at = [[50, 0], [126, 64], [152, 141], [150, 218], [146, 295], [80, 295], [80, 218], [44, 150]][Math.min(i, 7)];
      return { x: W / 2 + dir * at[0] * k, y: H * 0.42 + at[1] * k, size: (i ? 66 : 92) * k };
    }
    const k = Math.min(1.35, W / 1150, H / 520);
    return { x: W / 2 + dir * (74 + i * 104 - (i ? 0 : 4)) * k, y: H * 0.62 + (i % 2 ? 26 : 0) * k, size: (i ? 92 : 116) * k };
  }

  /* ---- timing ---- */
  tween(ms, fn, ease = (t) => t) {
    return new Promise((res) => { this.tweens.push({ t0: this.now, ms, fn, ease, res }); });
  }
  wait(ms) { return this.tween(ms, () => {}); }
  skip() { this.speed = 60; this.fast = true; }

  frame(t) {
    if (this.dead) return;
    const real = Math.min(50, t - this.last);
    this.last = t;
    if (this.stop > 0) this.stop -= real;
    else {
      const dt = real * this.speed;
      this.now += dt;
      const live = this.tweens; this.tweens = [];
      live.forEach((w) => {
        const p = Math.min(1, (this.now - w.t0) / w.ms);
        w.fn(w.ease(p));
        if (p >= 1) w.res(); else this.tweens.push(w);
      });
      const f = 1 - Math.exp(-dt / 85);
      this.units.forEach((u) => {
        if (u.out) return;
        const p = this.spot(u);
        u.x += (p.x - u.x) * f; u.y += (p.y - u.y) * f; u.size += (p.size - u.size) * f;
        u.flash = Math.max(0, u.flash - dt / 160);
      });
      this.bits = this.bits.filter((b) => { b.life -= real / b.ms; b.x += b.vx * real / 16; b.y += b.vy * real / 16; b.vy += b.gr * real / 16; b.rot += b.vr; return b.life > 0; });
      this.texts = this.texts.filter((b) => { b.age += dt; return b.age < b.ms; });
    }
    this.shake *= 0.86;
    this.draw(t);
    this.raf = requestAnimationFrame(this.frame);
  }

  /* ---- drawing ---- */
  draw(t) {
    const { g, d, W, H } = this;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, W, H);
    if (this.shake > 0.3) g.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    const us = [...this.units.values()].filter((u) => !u.gone).sort((a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || a.y - b.y);
    us.forEach((u) => { if (!u.out) { g.fillStyle = "rgba(28,20,64,.2)"; g.beginPath(); g.ellipse(u.x + u.ox, u.y + u.size * 0.42, u.size * 0.36 * u.pop, u.size * 0.1 * u.pop, 0, 0, 7); g.fill(); } });
    us.forEach((u) => this.unit(u, t));
    const up = us.filter((u) => !u.out);
    up.forEach((u) => this.tags(u));
    up.forEach((u) => this.numbers(u)); // numbers always sit above every sticker
    this.bits.forEach((b) => {
      g.save(); g.translate(b.x, b.y); g.rotate(b.rot); g.globalAlpha = Math.min(1, b.life * 2); g.fillStyle = b.c;
      if (b.star) { g.beginPath(); for (let i = 0; i < 10; i += 1) { const r = i % 2 ? b.r * 0.45 : b.r; g.lineTo(Math.cos(i * 0.628) * r, Math.sin(i * 0.628) * r); } g.fill(); } else if (b.sq) g.fillRect(-b.r / 2, -b.r / 3, b.r, b.r * 0.66); else { g.beginPath(); g.arc(0, 0, b.r * b.life, 0, 7); g.fill(); }
      g.restore();
    });
    (this.shots || []).forEach((s) => { g.save(); g.translate(s.x, s.y); g.rotate(s.rot); g.drawImage(stickerCanvas(s.e), -s.r, -s.r, s.r * 2, s.r * 2); g.restore(); });
    this.texts.forEach((b) => {
      const p = b.age / b.ms;
      const k = p < 0.2 ? backOut(p / 0.2) : 1;
      g.save(); g.translate(b.x, b.y - out(p) * 34); g.scale(k, k); g.globalAlpha = p > 0.7 ? (1 - p) / 0.3 : 1;
      this.label(b.text, 0, 0, b.size, b.c); g.restore();
    });
  }
  label(text, x, y, size, fill) {
    const { g } = this;
    g.font = `${size}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    g.lineWidth = size * 0.34; g.strokeStyle = "#fff"; g.strokeText(text, x, y);
    g.lineWidth = size * 0.08; g.fillStyle = fill; g.fillText(text, x, y);
  }
  unit(u, t) {
    const { g } = this;
    const s = u.size * 1.34 * GROW[u.tier];
    const idle = u.out ? 0 : Math.sin(t / 300 + u.phase);
    g.save();
    g.translate(u.x + u.ox, u.y + u.oy + u.size * 0.42);
    g.rotate(u.rot);
    g.scale(u.pop * u.sx * (1 - idle * 0.018), u.pop * u.sy * (1 + idle * 0.03));
    if (GLOW[u.tier]) {
      const r = s * (0.66 + 0.04 * Math.sin(t / 240 + u.phase));
      const gl = g.createRadialGradient(0, -s * 0.36, r * 0.3, 0, -s * 0.36, r);
      gl.addColorStop(0, `rgba(${GLOW[u.tier]},.9)`); gl.addColorStop(1, `rgba(${GLOW[u.tier]},0)`);
      g.fillStyle = gl; g.beginPath(); g.arc(0, -s * 0.36, r, 0, 7); g.fill();
    }
    g.save();
    if (this.left(u)) g.scale(-1, 1);
    const img = stickerCanvas(u.e);
    g.drawImage(img, -s / 2, -s * 0.84, s, s);
    if (u.flash > 0) { g.globalAlpha = u.flash; g.filter = "brightness(0) invert(1)"; g.drawImage(img, -s / 2, -s * 0.84, s, s); g.filter = "none"; g.globalAlpha = 1; }
    g.restore();
    const mid = -s * 0.34;
    if (u.shield) {
      g.fillStyle = "rgba(90,170,255,.2)"; g.strokeStyle = "#eaf6ff"; g.lineWidth = 3.5;
      g.beginPath(); g.arc(0, mid, s * 0.46, 0, 7); g.fill(); g.stroke();
    }
    g.restore();
  }
  tags(u) {
    const { g } = this;
    const r = Math.max(12, u.size * 0.19);
    const gap = u.size * 0.27;
    if (u.poison > 0) {
      const [x, y] = [u.x + u.ox - gap * 1.5, u.y + u.oy - u.size * 0.3];
      g.beginPath(); g.arc(x, y, r * 0.8, 0, 7); g.fillStyle = "#7a35c9"; g.fill(); g.lineWidth = 3; g.strokeStyle = "#fff"; g.stroke();
      g.fillStyle = "#fff"; g.font = `${r}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(u.poison, x, y + 1);
    }
    if (u.tier > 1) this.label("★".repeat(u.tier - 1), u.x + u.ox, u.y + u.oy - u.size * (0.62 + (u.tier - 2) * 0.13), r * 0.95, "#e08a00");
    if (u.perk && !(u.perk === "shield" && !u.shield)) g.drawImage(stickerCanvas(PERK[u.perk]), u.x + u.ox + gap * 0.7, u.y + u.oy - u.size * 0.55, r * 2, r * 2);
  }
  numbers(u) {
    const y = u.y + u.oy + u.size * 0.46;
    const r = Math.max(12, u.size * 0.19);
    const gap = u.size * 0.27;
    this.badge(u.x + u.ox - gap, y, r, u.atk, "atk", u.pop);
    this.badge(u.x + u.ox + gap, y, r, Math.max(0, u.hp), "hp", u.pop);
  }
  badge(x, y, r, n, kind, pop) {
    const { g } = this;
    g.save(); g.translate(x, y); g.scale(pop, pop);
    g.beginPath();
    if (kind === "atk") for (let i = 0; i < 16; i += 1) { const q = i % 2 ? r * 0.84 : r * 1.12; g.lineTo(Math.cos(i * 0.3927) * q, Math.sin(i * 0.3927) * q); }
    else { g.moveTo(0, r * 1.12); g.bezierCurveTo(-r * 1.5, r * 0.1, -r * 1.15, -r * 1.2, 0, -r * 0.62); g.bezierCurveTo(r * 1.15, -r * 1.2, r * 1.5, r * 0.1, 0, r * 1.12); }
    g.closePath();
    g.lineJoin = "round"; g.lineWidth = 5; g.strokeStyle = "#fff"; g.stroke();
    g.fillStyle = kind === "atk" ? "#ffc928" : "#f0324b"; g.fill();
    g.fillStyle = kind === "atk" ? INK : "#fff"; g.font = `${r * (n > 99 ? 0.85 : 1.12)}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(n, 0, r * 0.04); g.restore();
  }

  /* ---- effects ---- */
  spray(x, y, n, colors, o = {}) {
    if (this.fast && !o.keep) return;
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * 6.28; const v = (o.v || 5) * (0.4 + Math.random());
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 1), gr: o.gr ?? 0.22, r: (o.r || 7) * (0.6 + Math.random() * 0.8), c: colors[i % colors.length], life: 1, ms: o.ms || 520, rot: Math.random() * 6, vr: 0.12, star: o.star, sq: o.sq });
    }
  }
  say(u, text, c, size = 26) { if (!this.fast) this.texts.push({ x: u.x + u.ox, y: u.y - u.size * 0.5, text, c, size, age: 0, ms: 850 }); }
  sound(n) { if (!this.fast) play(n); }
  thump(u, n, big) {
    u.flash = 1;
    const dir = this.left(u) ? -1 : 1;
    this.tween(240, (p) => { const q = 1 - p; u.sx = 1 + q * 0.28; u.sy = 1 - q * 0.26; u.rot = dir * q * 0.22; });
    this.spray(u.x + u.ox, u.y, big ? 16 : 9, ["#fff", "#ffc928", "#ff8a3d"], { star: true, v: big ? 8 : 5, r: big ? 11 : 8 });
    this.say(u, `-${n}`, "#e3203a", big ? 40 : 30);
  }
  async throwAt(src, u) {
    const e = src.e; const r = 17;
    const s = { e, x: src.x, y: src.y, r, rot: 0 };
    const [x0, y0] = [src.x, src.y - src.size * 0.2];
    this.shots = [...(this.shots || []), s];
    await this.tween(300, (p) => { s.x = x0 + (u.x - x0) * p; s.y = y0 + (u.y - y0) * p - Math.sin(p * Math.PI) * 74; s.rot = p * 9; });
    this.shots = this.shots.filter((q) => q !== s);
  }

  /* ---- playing the script ---- */
  async run() {
    await this.wait(750);
    const evs = this.fight.events;
    for (let i = 0; i < evs.length && !this.dead;) {
      const beat = [];
      const { g } = evs[i];
      while (i < evs.length && evs[i].g === g) { beat.push(evs[i]); i += 1; }
      await this.beat(beat);
    }
    if (this.dead) return;
    this.fast = false; this.speed = 1; this.shots = [];
    const w = this.fight.winner;
    const cheer = this.lines.flat();
    cheer.forEach((u, i) => { u.ox = 0; this.hop(u, 26, 380, i * 90); });
    if (w === this.mine) for (let k = 0; k < 4; k += 1) this.spray(this.W * (0.2 + k * 0.2), this.H * 0.3, 22, ["#ff4a3d", "#ffc928", "#2f7cf6", "#19b37d", "#fff"], { sq: true, v: 7, up: 5, gr: 0.14, r: 11, ms: 1700, keep: true });
    this.onEnd();
  }
  hop(u, h, ms, delay = 0) { return this.wait(Math.max(1, delay)).then(() => this.tween(ms, (p) => { u.oy = -Math.sin(p * Math.PI) * h; })); }
  U(id) { return this.units.get(id); }

  async beat(evs) {
    const kind = evs[0].t;
    if (kind === "clash") return this.clash(evs);
    const jobs = evs.map((ev) => this.one(ev));
    return Promise.all(jobs);
  }

  applyHit(ev, big) {
    const u = this.U(ev.u);
    if (ev.t === "block") { u.shield = false; this.sound("block"); this.say(u, "Blocked", "#2f7cf6", 22); this.spray(u.x, u.y, 12, ["#bfe3ff", "#fff"], { v: 6 }); return; }
    u.hp = ev.hp;
    this.thump(u, ev.lethal ? "KO" : ev.n, big);
  }

  async clash(evs) {
    const { a, b } = evs[0];
    const pair = [this.U(a), this.U(b)];
    const hits = evs.slice(1);
    const worst = Math.max(0, ...hits.map((h) => h.n || 0));
    const big = worst >= 10;
    const lunge = pair.map((u) => { const dir = this.left(u) ? 1 : -1; return { u, dir, far: this.W / 2 - dir * u.size * 0.34 - u.x }; });
    await this.tween(150, (p) => lunge.forEach(({ u, dir }) => { u.ox = -dir * 20 * p; u.rot = -dir * 0.2 * p; u.sx = 1 - 0.1 * p; }), out);
    await this.tween(110, (p) => lunge.forEach(({ u, dir, far }) => { u.ox = -dir * 20 + (far + dir * 20) * p; u.rot = dir * (0.34 * p - 0.2); u.sx = 1 + 0.16 * p; }), inn);
    if (!this.fast) { this.sound(big ? "big" : "hit"); this.stop = big ? 95 : 50; if (!this.calm) this.shake = big ? 20 : 8; }
    this.spray(this.W / 2, pair[0].y, big ? 14 : 7, ["#fff", "#ffe98a"], { star: true, v: big ? 10 : 7, r: big ? 15 : 10 });
    hits.forEach((h) => this.applyHit(h, big));
    const froms = pair.map((u) => u.ox);
    await this.tween(210, (p) => pair.forEach((u, i) => { u.ox = froms[i] * (1 - p); }), out);
    await this.wait(120);
  }

  async one(ev) {
    const u = this.U(ev.u?.uid ?? ev.u);
    const src = this.U(ev.src);
    switch (ev.t) {
      case "cast": this.hop(u, 22, 240); await this.wait(150); break;
      case "dmg": case "block":
        if (src !== u) { this.sound("shot"); await this.throwAt(src, u); }
        if (ev.t === "dmg") this.sound(ev.n >= 7 ? "big" : "hit");
        if (!this.calm && !this.fast) this.shake = Math.min(12, 3 + (ev.n || 0));
        this.applyHit(ev, ev.n >= 7); await this.wait(190); break;
      case "buff": {
        u.atk = ev.atk; u.hp = ev.hp;
        const bad = ev.a < 0 || ev.h < 0;
        this.sound(bad ? "no" : "pop");
        this.say(u, bad ? `${ev.a} attack` : `+${ev.a}/+${ev.h}`, bad ? "#6a4bd8" : "#0c8f5f", 23);
        await this.tween(200, (p) => { u.pop = 1 + Math.sin(p * Math.PI) * (bad ? -0.16 : 0.2); }); await this.wait(90); break;
      }
      case "heal": u.hp = ev.hp; this.sound("pop"); this.say(u, `+${ev.n}`, "#0c8f5f", 26); await this.tween(200, (p) => { u.pop = 1 + Math.sin(p * Math.PI) * 0.14; }); break;
      case "poison": u.poison = ev.n; this.sound("no"); this.say(u, "Poisoned", "#7a35c9", 22); this.spray(u.x, u.y, 8, ["#7a35c9", "#b98cf0"], { v: 4, gr: -0.05 }); await this.wait(240); break;
      case "ko": {
        this.sound("ko");
        const dir = this.left(u) ? -1 : 1;
        this.lines[u.side] = this.lines[u.side].filter((v) => v !== u);
        u.out = true;
        const [x0, y0] = [u.x + u.ox, u.y];
        u.ox = 0;
        this.spray(x0, y0, 10, ["#fff", "#e9e5ff"], { v: 4, r: 13, gr: -0.03, ms: 420 });
        this.tween(760, (p) => { u.x = x0 + dir * p * this.W * 0.42; u.y = y0 - Math.sin(p * 2.1) * this.H * 0.4 + p * p * this.H * 0.45; u.rot = dir * p * 11; }).then(() => { u.gone = true; }); // kept: its parting ability may still be playing
        await this.wait(230); break;
      }
      case "summon": {
        const v = this.make(ev.u);
        this.lines[v.side].splice(ev.at, 0, v);
        const p0 = this.spot(v); v.x = p0.x; v.y = p0.y; v.size = p0.size;
        this.sound("pop"); this.spray(v.x, v.y, 10, ["#fff", "#e9e5ff"], { v: 4, r: 12, gr: 0 });
        await this.tween(240, (p) => { v.pop = Math.max(0.01, p); }, backOut); break;
      }
      default:
    }
  }
}
