import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon, Seg } from "../components/ui";
import { noteArt, notesArt, oneArt, trayArt } from "../data/sample";
import { sampleTray } from "../lib/art";
import { findNote, findNotes, findOne, findPieces, learnTable, refine } from "../lib/detect";
import { getPrefs, setPrefs } from "../lib/prefs";
import { alike, crop, lightingAdvice, likeness, measure, pairSides } from "../lib/vision";

const SMALL = 270; // analysis width: enough for 25 coins, cheap enough to run live
const SHARP = 720; // width at which edges are traced once a photo is taken
const NOTES = 405; // analysis width for several notes at once, which have more edges to tell apart
const MAX_TRAY = 25;
const MAX_NOTES = 10;
const BUSY = 2.5; // a pattern this bold hides coins
const SURE = 0.58; // below this, what was found is a guess: ask instead

/* The table, remembered between pieces so that a sitting needs only one photo of it. */
let surface = null; // { table, url, at, sample }
const known = (sample) => (surface && surface.sample === !!sample && Date.now() - surface.at < 20 * 60e3 ? surface : null);

/** The part of a source that fills a box of this shape, like object-fit: cover. */
function cover(sw, sh, ratio) {
  const w = Math.min(sw, sh * ratio);
  const h = w / ratio;
  return [(sw - w) / 2, (sh - h) / 2, w, h];
}
const loadImage = (file) =>
  new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => no(new Error("That file is not a photo this browser can open."));
    img.src = URL.createObjectURL(file);
  });

/** Nothing was found, so the person shows where it is: drag to move, drag the corner to size. */
function Adjust({ canvas, bill, onUse, onBack }) {
  const [note, setNote] = useState(bill);
  const [q, setQ] = useState({ x: 0.5, y: 0.5, s: 0.62 }); // centre, and width as a share of the photo's width
  const box = useRef(null);
  const d = useRef(null);
  const ratio = canvas.width / canvas.height;
  const url = useMemo(() => canvas.toDataURL("image/jpeg", 0.7), [canvas]);
  const tall = (note ? q.s / 2.2 : q.s) * ratio;
  const down = (size) => (e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); d.current = { size, x: e.clientX, y: e.clientY, q }; };
  const move = (e) => {
    if (!d.current) return;
    const b = box.current.getBoundingClientRect();
    const dx = (e.clientX - d.current.x) / b.width;
    const dy = (e.clientY - d.current.y) / b.height;
    const from = d.current.q;
    setQ(d.current.size ? { ...from, s: Math.max(0.12, Math.min(1, from.s + (dx + (dy / ratio) * (note ? 2.2 : 1)))) }
      : { ...from, x: Math.max(0, Math.min(1, from.x + dx)), y: Math.max(0, Math.min(1, from.y + dy)) });
  };
  const up = () => { d.current = null; };
  const key = (e) => {
    const step = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }[e.key];
    if (step) { e.preventDefault(); setQ({ ...q, x: q.x + step[0], y: q.y + step[1] }); }
    if (e.key === "+" || e.key === "-") setQ({ ...q, s: Math.max(0.12, Math.min(1, q.s + (e.key === "+" ? 0.02 : -0.02))) });
  };
  return (
    <>
      <div className="still adjust"><div ref={box} style={{ "--r": ratio }}>
        <img src={url} alt="The photo" draggable="false" />
        <div className={`mark ${note ? "" : "round"}`} role="application" tabIndex={0} aria-label="Outline. Arrow keys move it, plus and minus size it." onKeyDown={key}
          style={{ left: `${(q.x - q.s / 2) * 100}%`, top: `${(q.y - tall / 2) * 100}%`, width: `${q.s * 100}%`, height: `${tall * 100}%` }}
          onPointerDown={down(false)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <i className="handle" onPointerDown={down(true)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        </div>
      </div></div>
      <div className="adjust-foot">
        <Seg label="Kind" value={note ? "bill" : "coin"} onChange={(v) => setNote(v === "bill")} options={[["coin", "Coin"], ["bill", "Banknote"]]} />
        <div className="two">
          <button className="act ghost" onClick={onBack}>Retake</button>
          <button className="act" onClick={() => onUse({ x: q.x - q.s / 2, y: q.y - tall / 2, w: q.s, h: tall, round: !note, bill: note, turn: 0 })}>Use this</button>
        </div>
      </div>
    </>
  );
}

/**
 * Three photos: the bare table, the front, the back. The first teaches the app what is not a coin.
 *
 * purpose: "new" → onDone([{ front, back }]) for one piece or a tray;
 *          "side" → a single photo of the missing side; "retake" → one piece again.
 * kind: what is being photographed, when that is known. Otherwise the person says, and it is remembered.
 */
export default function Camera({ sample, purpose = "new", hint, kind: given, startTray = false, onDone, onClose }) {
  const [kind, setKind] = useState(given || getPrefs().shoot);
  const notes = kind === "bill";
  const [tray, setTray] = useState(startTray);
  const [table, setTable] = useState(() => known(sample));
  const [phase, setPhase] = useState(() => (known(sample) ? "front" : "table"));
  const [byHand, setByHand] = useState(null); // a photo in which nothing was found
  const [note, setNote] = useState(null); // something worth saying for a few seconds
  const [boxes, setBoxes] = useState([]);
  const [tip, setTip] = useState(null);
  const [steady, setSteady] = useState(0);
  const [still, setStill] = useState(null); // { url, canvas, boxes, off:Set }
  const [front, setFront] = useState(null); // what the first side gave us
  const [pairs, setPairs] = useState(null); // [{ front, back }]
  const [picked, setPicked] = useState(null);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState(0);
  const [torch, setTorch] = useState(null);
  const video = useRef(null);
  const view = useRef(null);
  const file = useRef(null);
  const live = useRef({});
  const state = useRef({});
  state.current = { tray, notes, phase, still, pairs, front, table, byHand };
  // Whatever fires twice (the shutter, and the camera taking it by itself), the photos are handed over once.
  const over = useRef(false);
  const finish = (shots) => { if (over.current) return; over.current = true; onDone(shots); };
  useEffect(() => { if (!note) return undefined; const t = setTimeout(() => setNote(null), 5200); return () => clearTimeout(t); }, [note]);

  /* ---- where pictures come from: the camera, or the drawn sample ---- */
  useEffect(() => {
    if (sample) {
      const specs = phase === "table" ? [] : notes ? (tray ? notesArt() : [noteArt()]) : tray ? trayArt() : [oneArt()];
      live.current.src = sampleTray(specs, phase === "back" ? "back" : "front");
      const c = view.current?.querySelector("canvas");
      if (c) {
        c.width = live.current.src.width;
        c.height = live.current.src.height;
        c.getContext("2d").drawImage(live.current.src, 0, 0);
      }
      live.current.since = performance.now();
      live.current.armed = true; // nobody can turn a drawn coin over
      live.current.n = 0;
    }
  }, [sample, tray, notes, phase]);
  useEffect(() => {
    if (sample) return undefined;
    let stream;
    let gone = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("none");
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 2560 }, height: { ideal: 1920 } } });
        if (gone) { stream.getTracks().forEach((t) => t.stop()); return; }
        const el = video.current;
        el.srcObject = stream;
        await el.play();
        live.current.src = el;
        const track = stream.getVideoTracks()[0];
        const can = track.getCapabilities?.() || {};
        // Phones cannot focus on a coin held close. Zoomed in, they can stand back, which also flattens the perspective.
        if (can.zoom?.max >= 2 && !startTray && !state.current.notes) track.applyConstraints({ advanced: [{ zoom: 2 }] }).catch(() => undefined);
        live.current.zoom = can.zoom?.max >= 2 ? (z) => track.applyConstraints({ advanced: [{ zoom: z }] }).catch(() => undefined) : null;
        if (can.torch) setTorch({ on: false, set: (on) => track.applyConstraints({ advanced: [{ torch: on }] }) });
      } catch (e) {
        if (!gone) setError(e.name === "NotAllowedError" ? "The camera is blocked for this site. Allow it in the browser’s settings, or choose photos instead." : "No camera here. Choose photos instead.");
      }
    })();
    return () => { gone = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [sample]);

  const grab = useCallback((width) => {
    const s = live.current.src;
    const el = view.current;
    if (!s || !el) return null;
    const sw = s.videoWidth || s.width;
    const sh = s.videoHeight || s.height;
    if (!sw) return null;
    const ratio = el.clientWidth / el.clientHeight;
    const [x, y, w, h] = cover(sw, sh, ratio);
    const cw = Math.round(Math.min(width, w));
    const c = Object.assign(document.createElement("canvas"), { width: cw, height: Math.round(cw / ratio) });
    c.getContext("2d", { willReadFrequently: width <= SMALL }).drawImage(s, x, y, w, h, 0, 0, c.width, c.height);
    return c;
  }, []);

  const look = (c, width = SMALL) => {
    const s = Object.assign(document.createElement("canvas"), { width: Math.min(width, c.width), height: 0 });
    s.height = Math.round((c.height * s.width) / c.width);
    const x = s.getContext("2d", { willReadFrequently: true });
    x.imageSmoothingQuality = "high";
    x.drawImage(c, 0, 0, s.width, s.height);
    return { img: x.getImageData(0, 0, s.width, s.height), w: s.width, h: s.height };
  };

  /* ---- capture ---- */
  const cut = (c, b) => ({ data: crop(c, c.width, c.height, b), round: !!b.round, bill: !!b.bill });
  /** Find the piece, trace its edge on a sharper copy, cut it out. */
  const pick = (c, t, box) => {
    const { img, w, h } = look(c);
    const found = box || (state.current.notes ? findNote : findOne)(img, w, h, t);
    if (!found || found.score < SURE) return null;
    const fine = look(c, SHARP);
    return cut(c, refine(fine.img, fine.w, fine.h, found, t));
  };
  const keepTable = useCallback((c) => {
    const { img, w, h } = look(c);
    const t = learnTable(img, w, h);
    const thumb = Object.assign(document.createElement("canvas"), { width: 96, height: 96 });
    const m = Math.min(c.width, c.height);
    thumb.getContext("2d").drawImage(c, (c.width - m) / 2, (c.height - m) / 2, m, m, 0, 0, 96, 96);
    surface = { table: t, url: thumb.toDataURL("image/jpeg", 0.7), at: Date.now(), sample: !!sample };
    setTable(surface);
    setNote(t.busy > BUSY ? "That pattern is very bold and may hide a coin. Plain paper or wood works better." : null);
    setPhase("front");
    Object.assign(live.current, { armed: true, n: 0, last: null });
  }, [sample]);
  const settle = useCallback((shot) => {
    const { phase: at, front: first } = state.current;
    setByHand(null);
    if (purpose === "side") finish([{ front: shot, back: null }]);
    else if (at === "front") { setFront(shot); setPhase("back"); Object.assign(live.current, { armed: !!sample, n: 0, last: null, face: null, gone: 0 }); }
    else finish([{ front: first, back: shot }]);
  }, [onDone, purpose]);
  const take = useCallback((c) => {
    if (!c) return;
    setFlash((n) => n + 1);
    const { tray: isTray, phase: at, table: on } = state.current;
    if (at === "table") { keepTable(c); return; }
    if (isTray) {
      const { img, w, h } = look(c, state.current.notes ? NOTES : SMALL);
      const fine = look(c, SHARP * 1.4);
      const found = (state.current.notes ? findNotes : findPieces)(img, w, h, on?.table).map((b) => refine(fine.img, fine.w, fine.h, b, on?.table));
      setStill({ url: c.toDataURL("image/jpeg", 0.7), canvas: c, boxes: found, off: new Set() });
      return;
    }
    const shot = pick(c, on?.table);
    if (shot) settle(shot);
    else setByHand(c);
  }, [keepTable, settle]);

  /* ---- live reading of the frame ---- */
  useEffect(() => {
    let timer;
    const step = () => {
      timer = setTimeout(step, 170);
      const st = state.current;
      if (st.still || st.pairs || st.byHand || document.hidden) return;
      const c = grab(SMALL);
      if (!c) return;
      const img = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
      const bare = st.phase === "table";
      const found = bare ? [] : st.notes ? (st.tray ? findNotes(img, c.width, c.height, st.table?.table, true) : [findNote(img, c.width, c.height, st.table?.table)].filter(Boolean)) : st.tray ? findPieces(img, c.width, c.height, st.table?.table) : [findOne(img, c.width, c.height, st.table?.table)].filter(Boolean);
      const one = st.tray ? null : found[0];
      const m = measure(img, c.width, c.height, live.current.grey, one);
      live.current.grey = m.grey;
      setBoxes(found);
      const light = lightingAdvice(m, !found.length);
      if (bare) { setSteady(0); setTip(light); return; }
      const moved = !!st.table && st.table.table.odd > 0.6 ? "This looks like a different surface. Tap 1 to photograph it." : null;
      if (st.tray) {
        setTip(light || moved || (found.length > (st.notes ? MAX_NOTES : MAX_TRAY) ? "Too many to read clearly. Split the tray." : null));
        return;
      }
      // The back counts only once the front has really gone: out of view for a moment, or a different picture on it.
      if (!live.current.armed) {
        const face = one && likeness(m.grey, c.width, c.height, one);
        live.current.face ||= face;
        const gone = !one || (face && live.current.face && alike(face, live.current.face) < 0.5);
        live.current.gone = gone ? (live.current.gone || 0) + 1 : 0;
        if (live.current.gone >= 4) live.current.armed = true;
      }
      const spills = one && (one.quad || [[one.x, one.y], [one.x + one.w, one.y + one.h]]).some(([x, y]) => x < 0.006 || y < 0.006 || x > 0.994 || y > 0.994);
      const was = live.current.last;
      live.current.last = one;
      // Judge steadiness by the coin, not the whole picture: a hand always trembles a little.
      const still = one && was && Math.hypot(one.x + one.w / 2 - was.x - was.w / 2, one.y + one.h / 2 - was.y - was.h / 2) < 0.016 && Math.abs(one.w / was.w - 1) < 0.03;
      live.current.best = Math.max((live.current.best || 0) * 0.97, m.sharp);
      const crisp = sample || (m.sharp > 28 && m.sharp > live.current.best * 0.7);
      const wait = sample ? performance.now() - (live.current.since || 0) < 1100 : false;
      const good = one && one.score > SURE && live.current.armed && !spills && !light && still && crisp && !wait;
      live.current.n = good ? (live.current.n || 0) + 1 : Math.max(0, (live.current.n || 0) - 2);
      setSteady(Math.min(1, live.current.n / 5));
      setTip(light || (!one ? moved || (st.notes ? "Put one note in the middle." : "Put one coin in the middle.") : !live.current.armed ? "Turn it over." : spills ? "Move back until it all fits." : !still ? "Hold steady." : !crisp ? "Move back a little to focus." : null));
      if (live.current.n >= 5) {
        live.current.n = 0;
        setSteady(0);
        take(grab(2200));
      }
    };
    step();
    return () => clearTimeout(timer);
  }, [grab, take, sample]);

  const shoot = () => take(grab(tray ? 3200 : 2200));

  const choose = async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    if (!files.length) return;
    try {
      const imgs = await Promise.all(files.slice(0, 3).map(loadImage));
      const shots = imgs.map((img) => {
        const k = Math.min(1, 3200 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = Object.assign(document.createElement("canvas"), { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        return c;
      });
      setError("");
      if (!tray && purpose !== "side" && (shots.length === 3 || (shots.length === 2 && phase !== "back"))) {
        // Two photos are the two sides. Three are the table and then the two sides.
        const [f, b] = shots.slice(-2);
        const t = shots.length === 3 ? learnTable(...Object.values(look(shots[0]))) : null;
        const whole = { x: 0, y: 0, w: 1, h: 1, round: false, bill: notes };
        finish([{ front: pick(f, t) || cut(f, whole), back: pick(b, t) || cut(b, whole) }]);
      } else take(shots[0]);
    } catch (err) { setError(err.message); }
  };

  /* ---- tray: accept a side, pair the two ---- */
  const accept = () => {
    const keep = still.boxes.filter((_, i) => !still.off.has(i));
    const cuts = keep.map((b) => cut(still.canvas, b));
    if (phase === "front") {
      setFront({ boxes: keep, cut: cuts });
      setPhase("back");
      setStill(null);
    } else {
      const match = pairSides(front.boxes, keep);
      const spare = keep.map((_, j) => j).filter((j) => !match.includes(j));
      setPairs([...front.cut.map((f, i) => ({ front: f, back: match[i] === null ? null : cuts[match[i]] })), ...spare.map((j) => ({ front: null, back: cuts[j] }))]);
      setStill(null);
    }
  };
  const tapBack = (i) => {
    if (picked === null) { setPicked(i); return; }
    if (picked !== i) {
      const next = pairs.map((p) => ({ ...p }));
      [next[i].back, next[picked].back] = [next[picked].back, next[i].back];
      setPairs(next.filter((p) => p.front || p.back));
    }
    setPicked(null);
  };

  const skipBack = () => finish(tray ? front.cut.map((f) => ({ front: f, back: null })) : [{ front, back: null }]);
  const zoomTo = (many, flat) => live.current.zoom?.(many || flat ? 1 : 2); // a coin is small, a note is not
  const switchTo = (k) => {
    setKind(k);
    if (!given) setPrefs({ shoot: k });
    setBoxes([]);
    Object.assign(live.current, { n: 0, last: null });
    zoomTo(tray, k === "bill");
  };
  const n = still ? still.boxes.length - still.off.size : boxes.length;
  const goTo = (k) => { // tap a finished step to do it again
    setBoxes([]); setStill(null); setByHand(null); setTip(null);
    if (k !== "back") setFront(null);
    Object.assign(live.current, { armed: true, n: 0, last: null });
    setPhase(k);
  };
  const steps = [["table", "Background", table?.url], ["front", purpose === "side" ? "The side" : "Front", !tray && front?.data], ...(purpose === "side" ? [] : [["back", "Back", null]])];
  const at = steps.findIndex(([k]) => k === phase);
  const ask = phase === "table" ? "Clear the surface and photograph it empty" : purpose === "side" ? hint || "Photograph the missing side" : phase === "front" ? (tray ? (notes ? "Up to 8 notes, a finger’s width apart" : "Up to 25 coins on a plain surface") : hint || "Front side first") : tray ? "Turn each one over where it sits" : "Now the reverse";

  if (pairs) {
    const both = pairs.filter((p) => p.front && p.back).length;
    return (
      <section className="page pairs">
        <header className="bar"><button className="icon" onClick={() => setPairs(null)} aria-label="Back to the camera"><Icon name="back" /></button></header>
        <h2>{both === pairs.length ? `All ${both} paired` : `${both} of ${pairs.length} paired`}</h2>
        <p className="hint">Fronts above, reverses below. To swap two reverses, tap one and then the other.</p>
        <ol>
          {pairs.map((p, i) => (
            <li key={i}>
              {p.front ? <img src={p.front.data} alt={`Front ${i + 1}`} /> : <span className="gap" />}
              <button className={picked === i ? "on" : ""} onClick={() => tapBack(i)} aria-label={`Reverse ${i + 1}`}>{p.back ? <img src={p.back.data} alt="" /> : <span className="gap">None</span>}</button>
            </li>
          ))}
        </ol>
        <div className="dock"><button className="act" onClick={() => finish(pairs)}>Send {pairs.length} to review</button></div>
      </section>
    );
  }

  return (
    <section className={`camera ${tray ? "is-tray" : ""}`} aria-label="Camera">
      <ol className="steps" aria-label="Steps">
        {steps.map(([k, l, url], i) => (
          <li key={k} className={i < at ? "is-done" : i === at ? "is-now" : ""} aria-current={i === at ? "step" : undefined}>
            <button disabled={i >= at} onClick={() => goTo(k)} aria-label={i < at ? `${l}, done. Photograph it again` : `Step ${i + 1}, ${l}`}>
              <span>{i < at && url ? <img src={url} alt="" /> : i < at ? <Icon name="check" size={16} /> : i + 1}</span>{l}
            </button>
          </li>
        ))}
      </ol>
      <div className="finder" ref={view}>
        {sample ? <canvas /> : <video ref={video} playsInline muted autoPlay />}
        {tray && !still && phase !== "table" && <div className="gridlines" />}
        {tray && phase === "back" && !still && front?.boxes.map((b, i) => <i key={`g${i}`} className={`echo ${b.round ? "round" : ""}`} style={place(b)} />)}
        {!still && !byHand && boxes.map((b, i) => <i key={i} className={`mark ${b.round ? "round" : ""}`} style={place(b)} />)}
        {!tray && !still && !byHand && phase !== "table" && <div className="corners" style={{ "--p": steady }}><i /><i /><i /><i /></div>}
        {still && (
          <div className="still"><div style={{ "--r": still.canvas.width / still.canvas.height }}>
            <img src={still.url} alt="Captured tray" />
            {still.boxes.map((b, i) => (
              <button key={i} className={`mark ${b.round ? "round" : ""} ${still.off.has(i) ? "off" : ""}`} style={{ ...place(b), animationDelay: `${i * 28}ms` }}
                onClick={() => { const off = new Set(still.off); if (!off.delete(i)) off.add(i); setStill({ ...still, off }); }} aria-label={`Piece ${i + 1}, ${still.off.has(i) ? "left out" : "kept"}`}><b>{i + 1}</b></button>
            ))}
          </div></div>
        )}
        {byHand && <Adjust canvas={byHand} bill={notes || !!front?.bill} onBack={() => setByHand(null)} onUse={(b) => settle(pick(byHand, table?.table, b))} />}
        {flash > 0 && <div key={flash} className="flash" />}
        {error && <p className="blocked">{error}</p>}
      </div>
      <header className="camera-top">
        <button className="icon" onClick={onClose} aria-label="Close the camera"><Icon name="close" /></button>
        <p aria-live="polite">{still ? (still.boxes.some((b) => !b.round && !b.bill) ? "Spread out any that touch, then retake" : n ? "Tap any outline to leave it out" : "Nothing found. Try a plainer background.") : byHand ? "Show me where it is" : note || tip || ask}</p>
        {torch ? <button className="icon" aria-pressed={torch.on} onClick={() => { torch.set(!torch.on).catch(() => undefined); setTorch({ ...torch, on: !torch.on }); }} aria-label="Torch"><Icon name="torch" /></button> : <span className="icon" />}
      </header>
      <footer className="camera-foot">
        {byHand ? null : still ? (
          <div className="two">
            <button className="act ghost" onClick={() => setStill(null)}>Retake</button>
            <button className="act" disabled={!n} onClick={accept}>{phase === "front" ? `Keep ${n}` : `Match ${n}`}</button>
          </div>
        ) : (
          <>
            <p className="camera-ask">{phase === "table" ? <><span>Then tap the shutter</span><button className="text" onClick={() => setPhase("front")}>Skip</button></> : tray ? <><b className="count">{n}</b> {n === 1 ? "piece" : "pieces"} in view</> : phase === "front" ? "Hold still and it takes itself" : ask}{phase === "back" && <button className="text" onClick={skipBack}>Skip the reverse</button>}</p>
            {phase !== "back" && <Seg label="What are you photographing?" value={kind} onChange={switchTo} options={[["coin", tray ? "Coins" : "Coin"], ["bill", tray ? "Banknotes" : "Banknote"]]} />}
            <div className="shutter-row">
              <button className="icon big" onClick={() => file.current.click()} aria-label="Choose photos"><Icon name="image" /></button>
              <button className="shutter" onClick={shoot} aria-label="Take the photo" disabled={!!error && !sample}><i style={{ "--p": tray ? 0 : steady }} /></button>
              {phase !== "back" && purpose === "new" ? <Seg label="Mode" value={tray ? "tray" : "one"} onChange={(v) => { setTray(v === "tray"); setBoxes([]); zoomTo(v === "tray", notes); }} options={[["one", "One"], ["tray", "Tray"]]} /> : <span className="spacer" />}
            </div>
            {sample && <p className="hint">Sample {phase === "table" ? "table" : tray ? "tray" : notes ? "note" : "coin"}. The real camera opens after you sign in.</p>}
          </>
        )}
      </footer>
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={choose} />
    </section>
  );
}
const place = (b) => ({ ...(b.turn ? { rotate: `${b.turn}deg` } : {}), left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` });
