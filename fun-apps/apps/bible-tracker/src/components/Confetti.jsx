import { useMemo } from "react";
import { createPortal } from "react-dom";

// A burst of leaves and petals from where you tapped.
const COLORS = ["#5E8C55", "#7FA56B", "#3F6B47", "#9DBB7E", "#C9A25A", "#D98C7E", "#E7C873", "#B7A6D4"];
const LEAF = "M0 0Q6 -7 14 0Q6 7 0 0Z";
const PETAL = "M0 0C3 -5 9 -5 9 0C9 5 3 5 0 0Z";

export function Confetti({ origin }) {
  const parts = useMemo(() => Array.from({ length: 46 }, (_, i) => {
    const angle = (i / 46) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
    const speed = 70 + Math.random() * 190;
    return {
      id: i,
      tx: Math.cos(angle) * speed,
      ty: Math.sin(angle) * speed * 0.8 + 60 + Math.random() * 80,
      rot: (Math.random() - 0.5) * 720,
      scale: 0.8 + Math.random() * 0.9,
      color: COLORS[i % COLORS.length],
      shape: i % 3 === 0 ? PETAL : LEAF,
      delay: Math.random() * 90,
      dur: 1000 + Math.random() * 500,
    };
  }), [origin]);
  if (!origin) return null;
  return createPortal(
    <div style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 9999, overflow: "hidden" }} aria-hidden>
      {parts.map((p) => (
        <svg key={p.id} width="18" height="14" viewBox="-2 -7 18 14"
          style={{ position: "fixed", left: origin.x, top: origin.y, "--tx": `${p.tx}px`, "--ty": `${p.ty}px`, "--rot": `${p.rot}deg`, animation: `petal ${p.dur}ms cubic-bezier(.2,.6,.4,1) ${p.delay}ms forwards` }}>
          <path d={p.shape} fill={p.color} transform={`scale(${p.scale})`} />
        </svg>
      ))}
    </div>,
    document.body,
  );
}
