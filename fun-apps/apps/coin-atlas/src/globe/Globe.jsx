import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { GlobeEngine } from "./engine";

/** Keeps one globe alive behind every screen; the app moves and resizes it instead of remounting. */
const Globe = forwardRef(function Globe({ map, layout, flat, selected, visible, interactive, onPick }, ref) {
  const box = useRef(null);
  const gl = useRef(null);
  const fx = useRef(null);
  const eng = useRef(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const lay = useRef(layout);
  lay.current = layout;

  useEffect(() => {
    const e = new GlobeEngine(gl.current, fx.current, {
      onPick: (id) => pick.current?.(id),
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    });
    eng.current = e;
    if (import.meta.env.DEV) window.__globe = e;
    const ro = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = box.current;
      if (!w || !h) return;
      e.resize(w, h);
      e.setLayout(lay.current(w, h), false);
    });
    ro.observe(box.current);
    return () => { ro.disconnect(); e.destroy(); };
  }, []);

  useEffect(() => { eng.current.setMap(map); }, [map]);
  useEffect(() => { if (eng.current.w) eng.current.setLayout(layout(eng.current.w, eng.current.h)); }, [layout]);
  useEffect(() => {
    const e = eng.current;
    if (flat !== (e.morph > 0.5)) e.setFlat(flat);
  }, [flat]);
  useEffect(() => {
    eng.current.paused = !visible;
    eng.current.dirty = true;
  }, [visible]);
  useEffect(() => { eng.current.interactive = interactive; }, [interactive]);
  useEffect(() => {
    const e = eng.current;
    e.select(selected);
    if (selected) e.focus(Number(selected.split(":")[1]), 0.9);
  }, [selected]);

  useImperativeHandle(ref, () => ({
    deposit: (o) => eng.current.deposit(o),
    reset: () => eng.current.flyTo(eng.current.view.lon, 24, 1, 800),
  }), []);

  return (
    <div ref={box} className="globe" style={{ visibility: visible ? "visible" : "hidden" }}>
      <canvas ref={gl} />
      <canvas ref={fx} role="img" aria-label="World map of the collection. Use the Cabinet for a list." />
    </div>
  );
});
export default Globe;
