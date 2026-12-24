/*
  Motion, after Apple's "Designing Fluid Interfaces" (WWDC18) and "Animate with springs" (WWDC23):
  springs instead of durations, no overshoot unless a flick earned it, everything can be caught mid-flight,
  and a release goes where its momentum was heading.
*/
export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Where a flick would coast to, with a scroll view's friction. Velocity in px/s. */
export const project = (v, rate = 0.998) => ((v / 1000) * rate) / (1 - rate);

/** Past an edge the finger keeps moving the thing, but less and less. */
export const rubber = (over, size) => Math.sign(over) * (1 - 1 / ((Math.abs(over) * 0.55) / size + 1)) * size;

/** A spring you can stop and redirect. duration is perceptual, bounce 0 means no overshoot. Returns stop(). */
export function spring({ from, to, velocity = 0, duration = 0.42, bounce = 0, onUpdate, onDone }) {
  if (calm()) { onUpdate(to); onDone?.(); return () => undefined; }
  const w = (2 * Math.PI) / duration;
  const z = 1 - bounce;
  const x0 = from - to;
  const at = (t) => {
    if (z >= 1) return (x0 + (velocity + w * x0) * t) * Math.exp(-w * t);
    const d = w * Math.sqrt(1 - z * z);
    return Math.exp(-z * w * t) * (x0 * Math.cos(d * t) + ((velocity + z * w * x0) / d) * Math.sin(d * t));
  };
  let raf;
  let t0;
  let last = x0;
  const tick = (now) => {
    t0 ??= now;
    const t = (now - t0) / 1000;
    const x = at(t);
    if (t > 0.05 && Math.abs(x) < 0.4 && Math.abs(x - last) < 0.2) { onUpdate(to); onDone?.(); return; }
    last = x;
    onUpdate(to + x);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}

/** The same curve for CSS and Web Animations, as linear(). It settles at about 1.6 times the perceptual duration. */
const curve = (bounce) => {
  const n = 28;
  const span = 1.6;
  const w = 2 * Math.PI;
  const z = 1 - bounce;
  const d = w * Math.sqrt(Math.max(1e-6, 1 - z * z));
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const t = (i / n) * span;
    return i === n ? 1 : 1 - (z >= 1 ? (1 + w * t) * Math.exp(-w * t) : Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t)));
  });
  return `linear(${pts.map((p) => p.toFixed(4)).join(",")})`;
};
const able = typeof CSS !== "undefined" && CSS.supports("transition-timing-function", "linear(0, 1)");
export const SPRING = able ? curve(0) : "cubic-bezier(.22,1,.36,1)";
const LIVELY = able ? curve(0.18) : "cubic-bezier(.3,1.35,.5,1)";

export function prepare() {
  const root = document.documentElement;
  root.style.setProperty("--spring", SPRING);
  root.style.setProperty("--lively", LIVELY);
  // iOS only shows :active, the instant press feedback, once something listens for touches.
  document.addEventListener("touchstart", () => undefined, { passive: true });
  // Keep the foot of a sheet above the keyboard.
  const v = window.visualViewport;
  v?.addEventListener("resize", () => root.style.setProperty("--kb", `${v.scale > 1.01 ? 0 : Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop))}px`));
}

/** Follows a finger's speed, forgetting anything older than a moment. */
export function tracker() {
  let pts = [];
  return {
    add(x, y, t) { pts.push([x, y, t]); pts = pts.filter((p) => t - p[2] < 90); },
    speed(now) {
      const a = pts[0];
      const b = pts.at(-1);
      if (!a || b[2] - a[2] < 8 || now - b[2] > 80) return [0, 0];
      return [((b[0] - a[0]) / (b[2] - a[2])) * 1000, ((b[1] - a[1]) / (b[2] - a[2])) * 1000];
    },
  };
}
