/* Tiny synth. No audio files; every sound is a few shaped oscillators. */
let ac = null;
let master = null;
let muted = false;
export const setMuted = (m) => { muted = m; };

function ready() {
  if (muted) return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ac) { ac = new AC(); master = ac.createGain(); master.gain.value = 0.22; master.connect(ac.destination); }
  if (ac.state === "suspended") ac.resume().catch(() => undefined);
  return ac;
}
function tone(f0, f1, dur, { type = "sine", vol = 1, at = 0 } = {}) {
  const t = ac.currentTime + at;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, freq, vol = 1, at = 0) {
  const t = ac.currentTime + at;
  const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = ac.createBufferSource();
  const f = ac.createBiquadFilter();
  const g = ac.createGain();
  s.buffer = b; f.type = "lowpass"; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f).connect(g).connect(master);
  s.start(t);
}
const tune = (notes, step, type = "triangle") => notes.forEach((n, i) => tone(n, n, step * 1.7, { type, vol: 0.6, at: i * step }));

const SOUNDS = {
  tap: () => tone(520, 640, 0.06, { vol: 0.35 }),
  peel: () => { noise(0.09, 3600, 0.35); tone(300, 620, 0.1, { vol: 0.5 }); },
  drop: () => { tone(240, 110, 0.12, { vol: 0.9 }); noise(0.05, 900, 0.5); },
  no: () => tone(190, 130, 0.14, { type: "square", vol: 0.22 }),
  coin: () => { tone(988, 988, 0.07, { type: "square", vol: 0.18 }); tone(1319, 1319, 0.16, { type: "square", vol: 0.18, at: 0.06 }); },
  roll: () => { for (let i = 0; i < 4; i += 1) noise(0.04, 1800 + i * 500, 0.4, i * 0.045); },
  up: () => tune([523, 659, 784], 0.06),
  fuse: () => { noise(0.35, 1400, 0.9); tone(120, 900, 0.3, { type: "sawtooth", vol: 0.3 }); tune([659, 784, 1047, 1319], 0.075); },
  shot: () => tone(700, 260, 0.12, { type: "triangle", vol: 0.4 }),
  hit: () => { noise(0.12, 1300, 1); tone(170, 60, 0.16, { vol: 1 }); },
  big: () => { noise(0.28, 900, 1.3); tone(130, 34, 0.32, { vol: 1.3 }); },
  block: () => tone(1200, 800, 0.12, { type: "triangle", vol: 0.5 }),
  ko: () => tone(600, 90, 0.35, { type: "square", vol: 0.16 }),
  pop: () => tone(300, 760, 0.1, { vol: 0.6 }),
  win: () => tune([523, 659, 784, 1047, 784, 1047], 0.1),
  lose: () => tune([392, 370, 349, 262], 0.17),
};
export function play(name) {
  try { if (ready()) SOUNDS[name](); } catch { /* sound is a bonus */ }
}
