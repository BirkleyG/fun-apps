import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { calm } from "../lib/motion";

const COINS = Array.from({ length: 16 }, (_, i) => {
  const a = -Math.PI / 2 + ((i % 8) - 3.5) * 0.3 + (i > 7 ? 0.14 : 0);
  const far = 150 + ((i * 53) % 90);
  return { "--x": `${Math.round(Math.cos(a) * far)}px`, "--y": `${Math.round(Math.sin(a) * far * 1.25)}px`, "--d": `${(i % 5) * 45}ms`, "--s": 0.6 + ((i * 7) % 6) / 10 };
});

/** A box in oxblood paper with a gilt ribbon. The lid is its own group so that it can fly off. */
function Box() {
  return (
    <svg className="gift-box" viewBox="0 0 100 104" aria-hidden="true">
      <defs>
        <linearGradient id="gift-wrap" x1="0" x2="1"><stop stopColor="#8f2a20" /><stop offset=".45" stopColor="#b23a2a" /><stop offset="1" stopColor="#6d1c17" /></linearGradient>
        <linearGradient id="gift-gilt" x1="0" x2="1" y2="1"><stop stopColor="#fae7b4" /><stop offset=".5" stopColor="#dcaa56" /><stop offset="1" stopColor="#a8752c" /></linearGradient>
      </defs>
      <path d="M14 50h72v50H14z" fill="url(#gift-wrap)" /><path d="M14 50h72v6H14z" fill="#3a0c0a" opacity=".4" />
      <path d="M43 50h14v50H43z" fill="url(#gift-gilt)" />
      <g className="lid">
        <path d="M9 34h82v17H9z" fill="url(#gift-wrap)" /><path d="M9 34h82v2H9z" fill="#e9806a" opacity=".5" />
        <path d="M42 34h16v17H42z" fill="url(#gift-gilt)" />
        <g fill="url(#gift-gilt)" stroke="#7d5420" strokeWidth="1.2" strokeLinejoin="round">
          <path d="M48 32C34 34 18 28 20 16 22 5 40 8 49 29z" /><path d="M52 32c14 2 30-4 28-16C78 5 60 8 51 29z" />
          <path d="M46 28c-8-1-17-4-17-10 1-6 11-2 17 10z" fill="#8a5b22" stroke="none" /><path d="M54 28c8-1 17-4 17-10-1-6-11-2-17 10z" fill="#8a5b22" stroke="none" />
          <rect x="43.5" y="24" width="13" height="11" rx="3" />
        </g>
      </g>
    </svg>
  );
}

/** Birkley's Christmas present to Dad: a small box on the home screen with a letter and a coupon in it. */
export default function Gift() {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const dialog = useRef(null);
  useEffect(() => { if (!open) return;
    dialog.current.showModal();
    dialog.current.querySelector("h2").focus({ preventScroll: true }); // start at the top, not at the button
    dialog.current.scrollTop = 0;
  }, [open]);
  useEffect(() => {
    if (!leaving) return undefined;
    const t = setTimeout(() => { setOpen(false); setLeaving(false); }, calm() ? 0 : 260);
    return () => clearTimeout(t);
  }, [leaving]);
  const close = () => setLeaving(true);
  return (
    <>
      <button className="gift" onClick={() => setOpen(true)} aria-label="A present. Open it" aria-haspopup="dialog"><Box /></button>
      {open && createPortal(
        <dialog ref={dialog} className={`gift-open ${leaving ? "leaving" : ""}`} aria-labelledby="gift-title"
          onCancel={(e) => { e.preventDefault(); close(); }} onClose={() => setOpen(false)} onClick={(e) => { if (!e.target.closest(".letter")) close(); }}>
          <div className="gift-burst" aria-hidden="true"><i className="glow" />{COINS.map((c, i) => <i key={i} className="coin" style={c} />)}<Box /></div>
          <div className="letter paper">
            <h2 id="gift-title" tabIndex={-1}>Merry Christmas Dad!</h2>
            <p>This is Coin Atlas, an excuse to FINALLY go through your coin collection, digitize it, and display it!</p>
            <p className="coupon">But also included is a COUPON to build or buy a really nice box to display your coins. Let’s dream it up together and make the perfect box that can actually sit out.</p>
            <p className="signed">Love,<b>Birkley</b></p>
            <button className="act" onClick={close}>Close</button>
          </div>
        </dialog>, document.body)}
    </>
  );
}
