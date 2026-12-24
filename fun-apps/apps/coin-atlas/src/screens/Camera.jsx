import { useCallback, useEffect, useRef, useState } from "react";
import { Icon, Seg } from "../components/ui";
import { oneArt, trayArt } from "../data/sample";
import { sampleTray } from "../lib/art";
import { crop, findPieces, lightingAdvice, measure, pairSides } from "../lib/vision";

const SMALL = 270; // analysis width: enough for 25 coins, cheap enough to run live
const MAX_TRAY = 25;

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

/**
 * purpose: "new" → onDone([{ front, back }]) for one piece or a tray;
 *          "side" → a single photo of the missing side; "retake" → one piece again.
 */
export default function Camera({ sample, purpose = "new", hint, startTray = false, onDone, onClose }) {
  const [tray, setTray] = useState(startTray);
  const [phase, setPhase] = useState("front");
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
  state.current = { tray, phase, still, pairs, front };

  /* ---- where pictures come from: the camera, or the drawn sample ---- */
  useEffect(() => {
    if (sample) {
      const specs = tray ? trayArt() : [oneArt()];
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
  }, [sample, tray, phase]);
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
        if (track.getCapabilities?.().torch) setTorch({ on: false, set: (on) => track.applyConstraints({ advanced: [{ torch: on }] }) });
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

  const look = (c) => {
    const k = SMALL / Math.max(c.width, 1);
    const s = Object.assign(document.createElement("canvas"), { width: SMALL, height: Math.round(c.height * k) });
    const x = s.getContext("2d", { willReadFrequently: true });
    x.imageSmoothingQuality = "high";
    x.drawImage(c, 0, 0, s.width, s.height);
    const img = x.getImageData(0, 0, s.width, s.height);
    return { img, w: s.width, h: s.height };
  };

  /* ---- capture ---- */
  const main = (found) => {
    // The one nearest the middle that is a sensible size.
    const ok = found.filter((b) => b.w > 0.16 && b.w * b.h < 0.9);
    return ok.sort((a, b) => Math.hypot(a.x + a.w / 2 - 0.5, a.y + a.h / 2 - 0.5) - Math.hypot(b.x + b.w / 2 - 0.5, b.y + b.h / 2 - 0.5))[0];
  };
  const take = useCallback((c) => {
    if (!c) return;
    setFlash((n) => n + 1);
    const { img, w, h } = look(c);
    const found = findPieces(img, w, h);
    const { tray: isTray, phase: at, front: first } = state.current;
    if (isTray) {
      setStill({ url: c.toDataURL("image/jpeg", 0.7), canvas: c, boxes: found, off: new Set() });
      return;
    }
    const box = main(found) || { x: 0.04, y: 0.04, w: 0.92, h: 0.92, round: false };
    const shot = { data: crop(c, c.width, c.height, box), round: !!box.round, bill: !!box.bill };
    if (purpose === "side") onDone([{ front: shot, back: null }]);
    else if (at === "front") { setFront(shot); setPhase("back"); live.current.armed = false; }
    else onDone([{ front: first, back: shot }]);
  }, [onDone, purpose]);

  /* ---- live reading of the frame ---- */
  useEffect(() => {
    let timer;
    const step = () => {
      timer = setTimeout(step, 150);
      const st = state.current;
      if (st.still || st.pairs || document.hidden) return;
      const c = grab(SMALL);
      if (!c) return;
      const img = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
      const found = findPieces(img, c.width, c.height);
      const one = st.tray ? null : main(found);
      const m = measure(img, c.width, c.height, live.current.grey, one);
      live.current.grey = m.grey;
      setBoxes(st.tray ? found : one ? [one] : []);
      const light = lightingAdvice(m);
      if (m.move > 7) live.current.armed = true;
      if (st.tray) {
        setTip(light || (found.length > MAX_TRAY ? "Too many to read clearly. Split the tray." : null));
        return;
      }
      if (st.phase === "front" && live.current.armed === undefined) live.current.armed = true;
      const wait = sample ? performance.now() - (live.current.since || 0) < 1100 : false;
      const good = one && live.current.armed && !light && m.move < 2.6 && (m.sharp > 60 || sample) && !wait;
      live.current.n = good ? (live.current.n || 0) + 1 : 0;
      setSteady(Math.min(1, live.current.n / 6));
      setTip(light || (!one ? "Put one coin or note on a plain surface." : !live.current.armed ? "Turn it over." : m.move >= 2.6 ? "Hold steady." : m.sharp <= 60 && !sample ? "Move back a little to focus." : null));
      if (live.current.n >= 6) {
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
      const imgs = await Promise.all(files.slice(0, 2).map(loadImage));
      const shots = imgs.map((img) => {
        const k = Math.min(1, 3200 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = Object.assign(document.createElement("canvas"), { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        return c;
      });
      setError("");
      if (!tray && shots.length === 2 && phase === "front" && purpose !== "side") {
        onDone([shots[0], shots[1]].reduce((o, c, i) => {
          const { img, w, h } = look(c);
          const box = main(findPieces(img, w, h)) || { x: 0, y: 0, w: 1, h: 1, round: false };
          o[0][i ? "back" : "front"] = { data: crop(c, c.width, c.height, box), round: !!box.round, bill: !!box.bill };
          return o;
        }, [{}]));
      } else take(shots[0]);
    } catch (err) { setError(err.message); }
  };

  /* ---- tray: accept a side, pair the two ---- */
  const accept = () => {
    const keep = still.boxes.filter((_, i) => !still.off.has(i));
    const cut = keep.map((b) => ({ data: crop(still.canvas, still.canvas.width, still.canvas.height, b), round: b.round, bill: b.bill }));
    if (phase === "front") {
      setFront({ boxes: keep, cut });
      setPhase("back");
      setStill(null);
    } else {
      const match = pairSides(front.boxes, keep);
      const spare = keep.map((_, j) => j).filter((j) => !match.includes(j));
      setPairs([...front.cut.map((f, i) => ({ front: f, back: match[i] === null ? null : cut[match[i]] })), ...spare.map((j) => ({ front: null, back: cut[j] }))]);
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

  const skipBack = () => onDone(tray ? front.cut.map((f) => ({ front: f, back: null })) : [{ front, back: null }]);
  const n = still ? still.boxes.length - still.off.size : boxes.length;
  const ask = purpose === "side" ? hint || "Photograph the missing side" : phase === "front" ? (tray ? "Up to 25 coins, or about 8 notes, on a plain surface" : hint || "Front side first") : tray ? "Turn each one over where it sits" : "Now the reverse";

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
        <div className="dock"><button className="act" onClick={() => onDone(pairs)}>Send {pairs.length} to review</button></div>
      </section>
    );
  }

  return (
    <section className={`camera ${tray ? "is-tray" : ""}`} aria-label="Camera">
      <div className="finder" ref={view}>
        {sample ? <canvas /> : <video ref={video} playsInline muted autoPlay />}
        {tray && !still && <div className="gridlines" />}
        {tray && phase === "back" && !still && front?.boxes.map((b, i) => <i key={`g${i}`} className={`echo ${b.round ? "round" : ""}`} style={place(b)} />)}
        {!still && boxes.map((b, i) => <i key={i} className={`mark ${b.round ? "round" : ""}`} style={place(b)} />)}
        {!tray && !still && <div className="corners" style={{ "--p": steady }}><i /><i /><i /><i /></div>}
        {still && (
          <div className="still"><div style={{ "--r": still.canvas.width / still.canvas.height }}>
            <img src={still.url} alt="Captured tray" />
            {still.boxes.map((b, i) => (
              <button key={i} className={`mark ${b.round ? "round" : ""} ${still.off.has(i) ? "off" : ""}`} style={{ ...place(b), animationDelay: `${i * 28}ms` }}
                onClick={() => { const off = new Set(still.off); if (!off.delete(i)) off.add(i); setStill({ ...still, off }); }} aria-label={`Piece ${i + 1}, ${still.off.has(i) ? "left out" : "kept"}`}><b>{i + 1}</b></button>
            ))}
          </div></div>
        )}
        {flash > 0 && <div key={flash} className="flash" />}
        {error && <p className="blocked">{error}</p>}
      </div>
      <header className="camera-top">
        <button className="icon" onClick={onClose} aria-label="Close the camera"><Icon name="close" /></button>
        <p aria-live="polite">{still ? (n ? "Tap any outline to leave it out" : "Nothing found. Try a plainer background.") : tip || ask}</p>
        {torch ? <button className="icon" aria-pressed={torch.on} onClick={() => { torch.set(!torch.on).catch(() => undefined); setTorch({ ...torch, on: !torch.on }); }} aria-label="Torch"><Icon name="torch" /></button> : <span className="icon" />}
      </header>
      <footer className="camera-foot">
        {still ? (
          <div className="two">
            <button className="act ghost" onClick={() => setStill(null)}>Retake</button>
            <button className="act" disabled={!n} onClick={accept}>{phase === "front" ? `Keep ${n}` : `Match ${n}`}</button>
          </div>
        ) : (
          <>
            <p className="camera-ask">{tray ? <><b className="count">{n}</b> {n === 1 ? "piece" : "pieces"} in view</> : ask}{phase === "back" && <button className="text" onClick={skipBack}>Skip the reverse</button>}</p>
            <div className="shutter-row">
              <button className="icon big" onClick={() => file.current.click()} aria-label="Choose photos"><Icon name="image" /></button>
              <button className="shutter" onClick={shoot} aria-label="Take the photo" disabled={!!error && !sample}><i style={{ "--p": tray ? 0 : steady }} /></button>
              {phase === "front" && purpose === "new" ? <Seg label="Mode" value={tray ? "tray" : "one"} onChange={(v) => { setTray(v === "tray"); setBoxes([]); }} options={[["one", "One"], ["tray", "Tray"]]} /> : <span className="spacer" />}
            </div>
            {sample && <p className="hint">Sample {tray ? "tray" : "coin"}. The real camera opens after you sign in.</p>}
          </>
        )}
      </footer>
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={choose} />
    </section>
  );
}
const place = (b) => ({ ...(b.turn ? { rotate: `${b.turn}deg` } : {}), left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` });
