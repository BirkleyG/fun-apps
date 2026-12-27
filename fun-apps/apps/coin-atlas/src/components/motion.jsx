import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { SPRING, calm, project, rubber, spring, tracker } from "../lib/motion";

const EDGE = 30; // how close to the left edge a swipe back starts, as on iOS

/**
 * A screen on top of the others. It slides in from the right (or up), or grows out of `origin`, the element that was
 * tapped. Swiping from the left edge drags it back. Children get leave(), which plays the way out and then closes.
 */
export function Pushed({ mode = "side", origin, base, onClose, onCover, className = "", children }) {
  const el = useRef(null);
  const x = useRef(1); // 1 is off screen, 0 is in place
  const stop = useRef(null);
  const gone = useRef(false);
  const done = useRef({ onClose, onCover });
  done.current = { onClose, onCover };

  const place = useCallback((k) => {
    x.current = k;
    if (!el.current) return;
    el.current.style.transform = k ? (mode === "up" ? `translateY(${k * 100}%)` : `translateX(${k * 100}%)`) : "";
    if (base.current) {
      base.current.style.transform = k < 1 && k > 0 && mode !== "up" ? `translateX(${(k - 1) * 28}%)` : "";
      base.current.style.setProperty("--dim", k < 1 ? (1 - k) * 0.55 : 0);
    }
  }, [mode, base]);
  const to = useCallback((k, velocity, then) => {
    stop.current?.();
    const size = mode === "up" ? window.innerHeight : window.innerWidth;
    stop.current = spring({ from: x.current * size, to: k * size, velocity, duration: 0.4, onUpdate: (v) => place(v / size), onDone: then });
  }, [mode, place]);

  /** Fly the coin between its slot and the stage. */
  const zoom = useCallback((out, then) => {
    const stage = el.current?.querySelector(".turn-body");
    const from = origin?.isConnected && origin.getBoundingClientRect();
    if (!stage || !from?.width || calm() || from.bottom < 0 || from.top > window.innerHeight) return false;
    const b = stage.getBoundingClientRect();
    const mover = stage.parentElement;
    const k = from.width / mover.querySelector(".side .face").offsetWidth;
    const small = `translate(${from.left + from.width / 2 - b.left - b.width / 2}px, ${from.top + from.height / 2 - b.top - b.height / 2}px) scale(${k})`;
    const opt = { duration: out ? 460 : 620, easing: SPRING, fill: out ? "forwards" : "backwards" };
    origin.style.opacity = 0;
    const frames = [{ transform: small }, { transform: "none" }];
    const a = mover.animate(out ? frames.reverse() : frames, opt);
    const fade = [{ backgroundColor: "transparent", backgroundSize: "0 0" }, {}];
    el.current.querySelector(".page")?.animate(out ? fade.reverse() : fade, { ...opt, duration: opt.duration * 0.6 });
    el.current.querySelectorAll(".bar, .stage-foot, .label, .below").forEach((n) => {
      const seen = [{ opacity: 0, transform: "translateY(26px)" }, { opacity: 1, transform: "none" }];
      n.animate(out ? seen.reverse() : seen, { ...opt, duration: out ? 200 : 560, delay: out ? 0 : 70 });
    });
    a.onfinish = () => { origin.style.opacity = ""; then(); };
    a.oncancel = () => { origin.style.opacity = ""; };
    return true;
  }, [origin]);

  useLayoutEffect(() => {
    const cover = () => done.current.onCover?.(true);
    if (origin && zoom(false, cover)) place(0);
    else { place(1); to(0, 0, cover); }
    return () => {
      stop.current?.();
      if (origin) origin.style.opacity = "";
      base.current?.style.removeProperty("transform");
      base.current?.style.setProperty("--dim", 0);
      done.current.onCover?.(false);
    };
  }, []);

  const leave = useCallback(() => {
    if (gone.current) return;
    gone.current = true;
    done.current.onCover?.(false);
    const close = () => done.current.onClose();
    if (!(x.current === 0 && origin && zoom(true, close))) to(1, 0, close);
  }, [origin, zoom, to]);

  useEffect(() => {
    if (mode === "up") return undefined;
    const n = el.current;
    let d = null;
    const start = (e) => {
      const t = e.touches[0];
      if (e.touches.length > 1 || t.clientX > EDGE || gone.current || e.target.closest(".scrim")) { d = null; return; }
      d = { x: t.clientX, y: t.clientY, on: false, track: tracker() };
      e.stopPropagation();
    };
    const move = (e) => {
      if (!d) return;
      const t = e.touches[0];
      const dx = t.clientX - d.x;
      if (!d.on) {
        if (Math.abs(t.clientY - d.y) > 10 && Math.abs(t.clientY - d.y) > dx) { d = null; return; }
        if (dx < 10) return;
        d.on = true;
        d.x += 10;
        stop.current?.();
        done.current.onCover?.(false);
      }
      e.preventDefault();
      d.track.add(t.clientX, t.clientY, e.timeStamp);
      place(Math.max(0, (t.clientX - d.x) / window.innerWidth));
    };
    const end = (e) => {
      if (!d?.on) { d = null; return; }
      const [v] = d.track.speed(e.timeStamp);
      d = null;
      if (e.type === "touchend" && x.current * window.innerWidth + project(v) > window.innerWidth / 2) {
        gone.current = true;
        to(1, v, () => done.current.onClose());
      } else to(0, v, () => done.current.onCover?.(true));
    };
    n.addEventListener("touchstart", start, { capture: true, passive: true });
    n.addEventListener("touchmove", move, { passive: false });
    n.addEventListener("touchend", end);
    n.addEventListener("touchcancel", end);
    return () => { n.removeEventListener("touchstart", start, { capture: true }); n.removeEventListener("touchmove", move); n.removeEventListener("touchend", end); n.removeEventListener("touchcancel", end); };
  }, [mode, place, to]);

  return <div className={`pushed from-${mode} ${className}`} ref={el}>{children(leave)}</div>;
}

/**
 * A sheet that follows the finger and rests at its detents: heights as fractions of the screen, smallest first.
 * Below the first it closes. Below the last, dragging the content moves the sheet; at the last, it scrolls.
 */
export function useSheet({ detents, onClose, enabled = true }) {
  const el = useRef(null);
  const body = useRef(null);
  const y = useRef(null);
  const stop = useRef(null);
  const rest = useRef(0);
  const closing = useRef(false);
  const [full, setFull] = useState(detents.length === 1);
  const close = useRef(onClose);
  close.current = onClose;

  const tall = () => el.current?.offsetHeight || window.innerHeight;
  const stops = useCallback(() => detents.map((d) => Math.max(0, tall() - Math.round(d * window.innerHeight))), [detents]);
  const place = useCallback((v) => {
    y.current = v;
    if (!el.current) return;
    el.current.style.transform = `translateY(${v}px)`;
    el.current.parentElement.style.setProperty("--open", Math.max(0, Math.min(1, 1 - v / tall())));
  }, []);
  const go = useCallback((i, velocity = 0) => {
    stop.current?.();
    rest.current = i;
    setFull(i === detents.length - 1);
    if (i < detents.length - 1) body.current?.scrollTo({ top: 0 });
    stop.current = spring({ from: y.current, to: stops()[i], velocity, bounce: velocity < -900 ? 0.12 : 0, onUpdate: place });
  }, [detents, stops, place]);
  const leave = useCallback((velocity = 0) => {
    if (closing.current) return;
    closing.current = true;
    if (!enabled) { close.current(); return; }
    stop.current?.();
    stop.current = spring({ from: y.current, to: tall() + 20, velocity: Number(velocity) || 0, duration: 0.36, onUpdate: place, onDone: () => close.current() });
  }, [enabled, place]);

  useLayoutEffect(() => {
    if (!enabled) { if (el.current) el.current.style.transform = ""; return undefined; }
    if (y.current === null) place(tall());
    go(rest.current);
    const fit = () => { stop.current?.(); place(stops()[rest.current]); };
    window.addEventListener("resize", fit);
    return () => { window.removeEventListener("resize", fit); stop.current?.(); };
  }, [enabled]);

  /** New content arrived, perhaps while the sheet was on its way out: bring it back. */
  const stay = useCallback(() => {
    body.current?.scrollTo({ top: 0 });
    if (!closing.current) return;
    closing.current = false;
    if (enabled) go(0);
  }, [enabled, go]);

  useEffect(() => {
    const n = el.current;
    if (!enabled || !n) return undefined;
    let d = null;
    const start = (e) => {
      d = null;
      if (e.touches.length > 1 || closing.current || e.target.closest("input, textarea, select, .dish [role=slider]")) return;
      const t = e.touches[0];
      d = { x: t.clientX, y: t.clientY, on: false, track: tracker(), grip: !body.current?.contains(e.target) };
    };
    const move = (e) => {
      if (!d) return;
      const t = e.touches[0];
      const dy = t.clientY - d.y;
      if (!d.on) {
        if (Math.hypot(dy, t.clientX - d.x) < 7) return;
        const last = rest.current === detents.length - 1;
        if (Math.abs(t.clientX - d.x) > Math.abs(dy) || (!d.grip && last && (dy < 0 || body.current.scrollTop > 0))) { d = null; return; }
        d.on = true;
        stop.current?.();
        d.from = y.current;
        d.y = t.clientY;
      }
      e.preventDefault();
      d.track.add(t.clientX, t.clientY, e.timeStamp);
      const top = stops().at(-1);
      const v = d.from + t.clientY - d.y;
      place(v < top ? top + rubber(v - top, 300) : v);
    };
    const end = (e) => {
      if (!d?.on) { d = null; return; }
      const [, v] = d.track.speed(e.timeStamp);
      d = null;
      const aim = y.current + project(v);
      const s = [...stops(), tall() + 60];
      let i = s.reduce((best, q, j) => (Math.abs(q - aim) < Math.abs(s[best] - aim) ? j : best), 0);
      if (e.type === "touchcancel") i = rest.current;
      if (i === detents.length) leave(v); else go(i, v);
    };
    const wheel = (e) => { if (rest.current < detents.length - 1 && e.deltaY > 0) go(rest.current + 1); };
    // A keyboard or screen reader can reach what a finger would first have to pull into view.
    const reach = (e) => { if (rest.current < detents.length - 1 && e.target.getBoundingClientRect().bottom > window.innerHeight) go(detents.length - 1); };
    n.addEventListener("focusin", reach);
    n.addEventListener("touchstart", start, { passive: true });
    n.addEventListener("touchmove", move, { passive: false });
    n.addEventListener("touchend", end);
    n.addEventListener("touchcancel", end);
    n.addEventListener("wheel", wheel, { passive: true });
    return () => { n.removeEventListener("focusin", reach); n.removeEventListener("touchstart", start); n.removeEventListener("touchmove", move); n.removeEventListener("touchend", end); n.removeEventListener("touchcancel", end); n.removeEventListener("wheel", wheel); };
  }, [enabled, detents, stops, place, go, leave]);

  const Grip = (
    <button type="button" className="grip" aria-label={detents.length > 1 ? (full ? "Make the sheet smaller" : "Make the sheet larger") : "Close"}
      onClick={() => (detents.length > 1 ? go(full ? 0 : detents.length - 1) : leave())}><i /></button>
  );
  return { el, body, full, leave, stay, Grip };
}

/** A tab's page: a large title that folds into a slim bar as you scroll, and keeps its place while you are elsewhere. */
export function Page({ title, count, away, className = "", children }) {
  const scroll = (e) => e.currentTarget.toggleAttribute("data-scrolled", e.currentTarget.scrollTop > 46);
  return (
    <section className={`page ${className} ${away ? "away" : ""}`} onScroll={scroll} inert={away ? "" : undefined}>
      <div className="navbar" aria-hidden="true" onClick={(e) => e.currentTarget.parentElement.scrollTo({ top: 0, behavior: "smooth" })}><span>{title}</span></div>
      <header className="title"><h1>{title}</h1>{count !== undefined && <p>{count}</p>}</header>
      {children}
    </section>
  );
}

const STEP = 92;
/** Years on a graduated scale. It is a real scroll view, so it has the phone's own momentum and snaps. */
export function Dial({ years, value, onChange, label }) {
  const el = useRef(null);
  const [near, setNear] = useState(value);
  const timer = useRef(0);
  const told = useRef(value);
  useLayoutEffect(() => { el.current.scrollLeft = value * STEP; }, []);
  useEffect(() => {
    if (value !== told.current) { told.current = value; el.current.scrollTo({ left: value * STEP, behavior: "smooth" }); }
  }, [value]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const read = () => {
    const i = Math.max(0, Math.min(years.length - 1, Math.round(el.current.scrollLeft / STEP)));
    setNear(i);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { if (i !== told.current) { told.current = i; onChange(i); } }, 90);
  };
  const jump = (i) => el.current.scrollTo({ left: i * STEP, behavior: calm() ? "auto" : "smooth" });
  return (
    <div className="dial">
      <ol ref={el} onScroll={read} aria-label={label}>
        {years.map((y, i) => <li key={y}><button aria-current={i === near ? "true" : undefined} onClick={() => jump(i)}>{y}</button></li>)}
      </ol>
    </div>
  );
}
