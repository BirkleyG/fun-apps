import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Star, X } from "@phosphor-icons/react";
import { fmtNum } from "../lib/dates";

export function Btn({ kind = "", icon: Icon, children, className = "", ...rest }) {
  return (
    <button type="button" className={`btn ${kind} ${className}`} {...rest}>
      {Icon && <Icon size={18} weight="bold" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function IconBtn({ icon: Icon, label, className = "", size = 20, ...rest }) {
  return (
    <button type="button" className={`icon-btn ${className}`} aria-label={label} title={label} {...rest}>
      <Icon size={size} weight="bold" aria-hidden="true" />
    </button>
  );
}

// Native <dialog>: focus is trapped and returned, and Escape closes, without extra code.
export function Dialog({ label, side = false, wide = false, className = "", style, onClose, children }) {
  const ref = useRef(null);
  const down = useRef(false);
  // Layout effect, so the dialog is open and measurable before anything inside runs its effects.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el.open) el.showModal();
    el.querySelector("[data-autofocus]")?.focus();
    document.documentElement.classList.add("locked");
    return () => {
      el.close();
      if (!document.querySelector("dialog[open]")) document.documentElement.classList.remove("locked");
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={`dialog ${side ? "side" : ""} ${wide ? "wide" : ""} ${className}`}
      style={style}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClose={() => { if (!ref.current?.open) onClose(); }} // Android's back gesture can close it natively
      onPointerDown={(e) => { down.current = e.target === ref.current; }}
      onClick={(e) => { if (e.target === ref.current && down.current) onClose(); }}
    >
      <div className="dialog-in">{children}</div>
    </dialog>
  );
}

export function DialogHead({ title, onClose }) {
  return (
    <header className="dialog-head">
      <h2>{title}</h2>
      <IconBtn icon={X} label="Close" onClick={onClose} />
    </header>
  );
}

export function Field({ label, hint, error, children, className = "" }) {
  return (
    <label className={`field ${className}`}>
      <span>{label}</span>
      {children}
      {error ? <small className="err" role="alert">{error}</small> : hint ? <small>{hint}</small> : null}
    </label>
  );
}

export function Segmented({ label, options, value, onChange, className = "" }) {
  return (
    <div className={`seg ${className}`} role="group" aria-label={label}>
      {options.map(([v, text, n]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
          {text}
          {n !== undefined && <small>{n}</small>}
        </button>
      ))}
    </div>
  );
}

export const Bar = ({ percent, label }) => (
  <span className="bar" role="img" aria-label={label || `${percent}%`}><i style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} /></span>
);

export function Stars({ value = 0, size = 18 }) {
  const v = Number(value) || 0;
  return (
    <span className="stars" role="img" aria-label={`${v} out of 5`} style={{ "--fill": `${(v / 5) * 100}%` }}>
      <span>{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} weight="fill" />)}</span>
      <span className="on">{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} weight="fill" />)}</span>
    </span>
  );
}

// Tap the left half of a star for a half. Arrow keys work too.
export function StarInput({ value, onChange, size = 34 }) {
  const v = Number(value) || 0;
  const [hover, setHover] = useState(null);
  const at = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.max(0.5, Math.min(5, Math.ceil(((e.clientX - r.left) / r.width) * 10) / 2));
  };
  const keys = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5 };
  return (
    <div className="star-input">
      <div
        role="slider" tabIndex={0} aria-label="Rating" aria-valuemin={0} aria-valuemax={5} aria-valuenow={v}
        onPointerMove={(e) => e.pointerType === "mouse" && setHover(at(e))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => onChange(at(e))}
        onKeyDown={(e) => { if (keys[e.key]) { e.preventDefault(); onChange(Math.max(0, Math.min(5, v + keys[e.key]))); } }}
      >
        <Stars value={hover ?? v} size={size} />
      </div>
      <output>{v ? `${v} / 5` : "Not rated"}</output>
      {v > 0 && <button type="button" className="link" onClick={() => onChange(0)}>Clear</button>}
    </div>
  );
}

export function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function CountUp({ value }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const a = from.current;
    from.current = value;
    if (a === value || calm()) { setShown(value); return undefined; }
    let raf;
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 700);
      setShown(a + (value - a) * (1 - (1 - k) ** 4));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return fmtNum(shown);
}

export function useToast() {
  const [toast, setToast] = useState(null);
  const show = useCallback((text, undo) => setToast({ text, undo, id: Math.random() }), []);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), toast.undo ? 8000 : 3500);
    return () => clearTimeout(t);
  }, [toast]);
  const node = (
    <div className="toast-dock" role="status">
      {toast && (
        <div className="toast" key={toast.id}>
          <span>{toast.text}</span>
          {toast.undo && <button type="button" onClick={() => { toast.undo(); setToast(null); }}>Undo</button>}
        </div>
      )}
    </div>
  );
  return [node, show];
}

export function Confetti({ colors }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || calm()) return undefined;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = canvas.offsetWidth, H = canvas.offsetHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    const bits = Array.from({ length: 110 }, () => ({
      x: Math.random() * W, y: -20 - Math.random() * H * 0.5, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3,
      r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.18, w: 6 + Math.random() * 9, h: 9 + Math.random() * 9,
      c: colors[Math.floor(Math.random() * colors.length)],
    }));
    let raf;
    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      let alive = false;
      for (const p of bits) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.03; p.r += p.vr;
        if (p.y < H + 20) alive = true;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.scale(1, Math.cos(p.r * 2));
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (alive) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="confetti" aria-hidden="true" />;
}

export function playFanfare() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [[523.25, 0, 0.3], [659.25, 0.13, 0.3], [783.99, 0.26, 0.3], [1046.5, 0.39, 0.8]].forEach(([freq, start, dur]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "triangle";
      osc.frequency.value = freq;
      const t = ctx.currentTime + start;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    });
    setTimeout(() => ctx.close(), 2000);
  } catch {
    /* sound is a bonus */
  }
}
