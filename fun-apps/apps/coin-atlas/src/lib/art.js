/* Drawn stand-ins for photographs, used only by the sample cabinet and the sample tray. */

const METALS = {
  silver: ["#f4f3ee", "#b9bab6", "#6f726f"], nickel: ["#e9e4da", "#a9a49a", "#5f5b54"],
  bronze: ["#e2a173", "#a35f37", "#4e2814"], copper: ["#eda07a", "#b05a37", "#54210f"],
  brass: ["#f6dc8f", "#c39a3e", "#6b4c15"], gold: ["#ffe9a0", "#d9a637", "#7c5310"],
  aluminium: ["#f2f4f4", "#c6cbcc", "#83898b"],
};
const cache = new Map();
const rng = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const hash = (t) => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483646, 7) + 1;

function arcText(x, str, r, mid, size, flip) {
  x.font = `600 ${size}px 'Atlas Figures', 'Baskervville Variable', serif`;
  const w = [...str].map((c) => x.measureText(c).width + size * 0.12);
  const total = w.reduce((a, b) => a + b, 0) / r;
  let a = mid + (flip ? total / 2 : -total / 2);
  [...str].forEach((c, i) => {
    const half = w[i] / r / 2;
    a += flip ? -half : half;
    x.save();
    x.rotate(a);
    x.translate(0, flip ? r : -r);
    x.fillText(c, 0, 0);
    x.restore();
    a += flip ? -half : half;
  });
}

const MOTIFS = [
  (x, r) => { for (let i = 0; i < 9; i += 1) { x.save(); x.rotate((i / 9) * 6.283); x.beginPath(); x.ellipse(0, -r * 0.62, r * 0.13, r * 0.34, 0, 0, 7); x.fill(); x.restore(); } x.beginPath(); x.arc(0, 0, r * 0.24, 0, 7); x.fill(); },
  (x, r) => { x.beginPath(); for (let i = 0; i < 16; i += 1) { const q = i % 2 ? r * 0.36 : r; x.lineTo(Math.sin((i / 16) * 6.283) * q, -Math.cos((i / 16) * 6.283) * q); } x.fill(); },
  (x, r) => { x.beginPath(); x.moveTo(-r * 0.8, r * 0.8); x.lineTo(-r * 0.8, -r * 0.2); x.lineTo(-r, -r * 0.7); x.lineTo(-r * 0.4, -r * 0.2); x.lineTo(0, -r); x.lineTo(r * 0.4, -r * 0.2); x.lineTo(r, -r * 0.7); x.lineTo(r * 0.8, -r * 0.2); x.lineTo(r * 0.8, r * 0.8); x.fill(); },
  (x, r) => { x.beginPath(); x.moveTo(-r * 0.75, -r * 0.8); x.lineTo(r * 0.75, -r * 0.8); x.quadraticCurveTo(r * 0.85, r * 0.45, 0, r); x.quadraticCurveTo(-r * 0.85, r * 0.45, -r * 0.75, -r * 0.8); x.fill(); },
  (x, r) => { x.beginPath(); x.moveTo(-r, r * 0.35); x.quadraticCurveTo(0, r * 0.95, r, r * 0.35); x.lineTo(r * 0.75, r * 0.75); x.lineTo(-r * 0.75, r * 0.75); x.fill(); x.beginPath(); x.moveTo(-r * 0.05, r * 0.3); x.lineTo(-r * 0.05, -r); x.lineTo(r * 0.75, r * 0.2); x.fill(); x.beginPath(); x.moveTo(-r * 0.18, r * 0.2); x.lineTo(-r * 0.18, -r * 0.7); x.lineTo(-r * 0.75, r * 0.2); x.fill(); },
];

function relief(x, dark, light, draw) {
  x.fillStyle = dark; x.save(); x.translate(2.6, 3); draw(); x.restore();
  x.fillStyle = light; x.save(); x.translate(-1.6, -1.8); draw(); x.restore();
}

function coin(spec, side, S) {
  const c = Object.assign(document.createElement("canvas"), { width: S, height: S });
  const x = c.getContext("2d");
  const r = S * 0.47;
  const rand = rng(hash(spec.legend + spec.year));
  const disc = (m, a, b) => {
    const [hi, mid, lo] = METALS[m] || METALS.nickel;
    const g = x.createLinearGradient(-r, -r, r, r);
    g.addColorStop(0, hi); g.addColorStop(0.42, mid); g.addColorStop(0.62, hi); g.addColorStop(1, lo);
    x.beginPath(); x.arc(0, 0, a, 0, 7);
    if (b) x.arc(0, 0, b, 0, 7, true);
    x.fillStyle = g; x.fill();
  };
  x.translate(S / 2, S / 2);
  x.textAlign = "center"; x.textBaseline = "middle";
  const outer = spec.ring || spec.metal;
  disc(outer, r);
  if (spec.ring) { disc(spec.metal, r * 0.68); }
  const [hi, , lo] = METALS[outer] || METALS.nickel;
  x.lineWidth = S * 0.014; x.strokeStyle = lo; x.globalAlpha = 0.75;
  x.beginPath(); x.arc(1, 1, r * 0.94, 0, 7); x.stroke();
  x.strokeStyle = hi; x.beginPath(); x.arc(-1, -1, r * 0.925, 0, 7); x.stroke();
  x.globalAlpha = 0.6; x.fillStyle = lo;
  for (let i = 0; i < 84; i += 1) { const a = (i / 84) * 6.283; x.beginPath(); x.arc(Math.cos(a) * r * 0.885, Math.sin(a) * r * 0.885, S * 0.0065, 0, 7); x.fill(); }
  x.globalAlpha = 0.9;
  const ink = METALS[spec.metal]?.[2] || lo;
  const lit = METALS[spec.metal]?.[0] || hi;
  if (side === "front") {
    relief(x, lo, hi, () => arcText(x, spec.legend.toUpperCase(), r * 0.77, 0, S * 0.078));
    relief(x, ink, lit, () => MOTIFS[hash(spec.legend) % MOTIFS.length](x, r * 0.4));
    relief(x, lo, hi, () => arcText(x, String(spec.year), r * 0.77, 0, S * 0.085, true));
  } else {
    const [n, ...unit] = spec.face.split(" ");
    relief(x, ink, lit, () => { x.font = `400 ${S * (n.length > 3 ? 0.26 : n.length > 1 ? 0.36 : 0.46)}px 'Atlas Figures', 'Baskervville Variable', serif`; x.fillText(n, 0, spec.hole ? -S * 0.24 : -S * 0.02); });
    relief(x, lo, hi, () => arcText(x, unit.join(" ").toUpperCase(), r * 0.77, 0, S * 0.085, true));
  }
  x.globalAlpha = 1;
  // wear
  for (let i = 0; i < 90; i += 1) {
    const a = rand() * 6.283; const q = Math.sqrt(rand()) * r * 0.95; const l = rand() * S * 0.05;
    x.strokeStyle = rand() > 0.5 ? "rgba(255,255,255,.13)" : "rgba(20,10,0,.13)"; x.lineWidth = 0.4 + rand();
    x.beginPath(); x.moveTo(Math.cos(a) * q, Math.sin(a) * q); x.lineTo(Math.cos(a) * q + (rand() - 0.5) * l, Math.sin(a) * q + (rand() - 0.5) * l); x.stroke();
  }
  if (spec.hole) { x.globalCompositeOperation = "destination-out"; x.beginPath(); x.arc(0, 0, r * 0.18, 0, 7); x.fill(); x.globalCompositeOperation = "source-over"; }
  return c;
}

function note(spec, side, S) {
  const c = Object.assign(document.createElement("canvas"), { width: S, height: Math.round(S * 0.48) });
  const x = c.getContext("2d");
  const [w, h] = [c.width, c.height];
  const hue = hash(spec.legend) % 360;
  x.fillStyle = `hsl(${hue} 24% 80%)`; x.fillRect(0, 0, w, h);
  x.strokeStyle = `hsl(${hue} 42% 34% / .5)`; x.lineWidth = 0.7;
  for (let k = 0; k < 26; k += 1) { x.beginPath(); for (let i = 0; i <= w; i += 6) x.lineTo(i, h / 2 + Math.sin(i / 38 + k * 0.24) * (h * 0.38) * Math.cos(k * 0.21 + i / 190)); x.stroke(); }
  x.strokeStyle = `hsl(${hue} 45% 26%)`; x.lineWidth = 3; x.strokeRect(9, 9, w - 18, h - 18); x.lineWidth = 1; x.strokeRect(15, 15, w - 30, h - 30);
  x.fillStyle = `hsl(${hue} 50% 20%)`; x.textAlign = "center"; x.textBaseline = "middle";
  const [n, ...unit] = spec.face.split(" ");
  x.font = `400 ${h * (n.length > 4 ? 0.24 : 0.34)}px 'Atlas Figures', 'Baskervville Variable', serif`;
  x.fillText(n, side === "front" ? w * 0.27 : w * 0.7, h * 0.48);
  x.font = `600 ${h * 0.085}px 'Atlas Figures', 'Baskervville Variable', serif`;
  x.fillText(spec.legend.toUpperCase(), w / 2, h * 0.15);
  x.fillText(`${unit.join(" ").toUpperCase()}  ·  ${spec.year}`, w / 2, h * 0.86);
  x.save(); x.translate(side === "front" ? w * 0.7 : w * 0.28, h * 0.5); x.beginPath(); x.ellipse(0, 0, h * 0.27, h * 0.33, 0, 0, 7); x.fillStyle = `hsl(${hue} 30% 70%)`; x.fill(); x.stroke(); x.fillStyle = `hsl(${hue} 45% 28%)`; MOTIFS[hash(spec.legend) % MOTIFS.length](x, h * 0.18); x.restore();
  return c;
}

export const drawPiece = (spec, side, size = 420) => (spec.kind === "bill" ? note : coin)(spec, side, size);

export function sampleFace(spec, side) {
  const key = `${spec.legend}|${spec.face}|${spec.year}|${side}`;
  if (!cache.has(key)) cache.set(key, drawPiece(spec, side).toDataURL("image/png"));
  return cache.get(key);
}

/** A tray of coins on dark felt, as the camera would see it, so the real detector has something to find. */
export function sampleTray(specs, side, W = 1200, H = 1600) {
  const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const x = c.getContext("2d");
  x.fillStyle = "#2b1d16"; x.fillRect(0, 0, W, H);
  const rand = rng(specs.length * 97 + 5);
  for (let i = 0; i < 9000; i += 1) { x.fillStyle = `rgba(${rand() > 0.5 ? "255,255,255" : "0,0,0"},.035)`; x.fillRect(rand() * W, rand() * H, 2, 2); }
  const many = specs.length > 1;
  // Four coins to a row; a banknote takes two places.
  const rows = [];
  specs.forEach((s) => {
    const span = many && s.kind !== "bill" ? 1 : 2;
    if (!rows.length || rows.at(-1).used + span > 4) rows.push({ used: 0, list: [] });
    rows.at(-1).list.push([s, rows.at(-1).used + span / 2, span]);
    rows.at(-1).used += span;
  });
  const cell = (W * 0.9) / 4;
  rows.forEach(({ list }, j) => list.forEach(([s, at, span], i) => {
    const bill = s.kind === "bill";
    const size = !many ? W * (bill ? 0.8 : 0.62) : bill ? cell * 1.72 : cell * (0.66 + (((j * 4 + i) * 7) % 5) * 0.055);
    const img = drawPiece(s, side, Math.round(size));
    x.save();
    x.translate(many ? W * 0.05 + cell * at + (rand() - 0.5) * 24 * (2 - span) : W / 2, H * 0.05 + ((H * 0.9) / rows.length) * (j + 0.5) + (rand() - 0.5) * 24);
    x.rotate(bill ? (i ? 0.1 : -0.13) : (rand() - 0.5) * 0.5);
    x.shadowColor = "rgba(0,0,0,.45)"; x.shadowBlur = 10; x.shadowOffsetY = 5;
    x.drawImage(img, -img.width / 2, -img.height / 2);
    x.restore();
  }));
  return c;
}
