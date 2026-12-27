import { useEffect, useRef, useState } from "react";
import { calm, project, spring, tracker } from "../lib/motion";
import { Face, Icon, Sheet } from "./ui";

const whole = (d) => ((Math.round(d) % 360) + 360) % 360;

/** One side under the finger. A coin turns freely; a note, once let go, comes to rest the right way up or upside down. */
function Dish({ piece, side, turn, onTurn }) {
  const el = useRef(null);
  const d = useRef(null);
  const stop = useRef(null);
  const at = useRef(turn);
  const [held, setHeld] = useState(false);
  const [deg, setDeg] = useState(turn);
  const photo = piece.photos[side];
  const free = photo.sample ? photo.sample.kind !== "bill" : !!photo.round;
  const show = (v) => { at.current = v; setDeg(v); };
  useEffect(() => () => stop.current?.(), []);
  const to = (rest, velocity = 0) => {
    stop.current?.();
    onTurn(whole(rest));
    if (calm()) show(rest);
    else stop.current = spring({ from: at.current, to: rest, velocity, duration: 0.45, onUpdate: show });
  };
  // Turned from outside, by a button.
  useEffect(() => { if (whole(at.current) !== turn && !d.current) to(at.current + ((((turn - whole(at.current)) % 360) + 540) % 360) - 180); }, [turn]);
  const down = (e) => {
    stop.current?.();
    e.currentTarget.setPointerCapture(e.pointerId);
    const b = el.current.getBoundingClientRect();
    d.current = { x: e.clientX, y: e.clientY, cx: b.left + b.width / 2, cy: b.top + b.height / 2, r: Math.min(b.width, b.height) / 2, from: at.current, track: tracker() };
    d.current.track.add(at.current, 0, e.timeStamp);
    setHeld(true);
  };
  const move = (e) => {
    const q = d.current;
    if (!q) return;
    const [rx, ry] = [e.clientX - q.cx, e.clientY - q.cy];
    const [dx, dy] = [e.clientX - q.x, e.clientY - q.y];
    // Like a finger on a record: only movement round the middle turns it, and near the middle it does not race.
    const r = Math.max(Math.hypot(rx, ry), q.r * 0.6);
    const round = ((rx * dy - ry * dx) / (r * Math.max(Math.hypot(rx, ry), 1))) * (180 / Math.PI);
    // A swipe straight across a note goes through its middle, so there a sideways swipe counts by itself.
    show(at.current + (free ? round : Math.abs(dx) > Math.abs(dy) ? dx * 0.9 : round));
    q.track.add(at.current, 0, e.timeStamp);
    Object.assign(q, { x: e.clientX, y: e.clientY });
  };
  const up = (e) => {
    const q = d.current;
    if (!q) return;
    d.current = null;
    setHeld(false);
    const [v] = q.track.speed(e.timeStamp);
    if (free) { to(at.current); return; }
    const gone = at.current + project(v) * 0.4 - q.from;
    to(q.from + (Math.abs(gone) > 35 ? Math.sign(gone) * 180 : 0), v);
  };
  const key = (e) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (step) { e.preventDefault(); to(at.current + step * (free ? (e.shiftKey ? 15 : 2) : 180)); }
  };
  return (
    <figure className={`dish ${free ? "free" : ""} ${held ? "held" : ""}`}>
      <div ref={el} role="slider" tabIndex={0} aria-label={side === "front" ? "Turn the front" : "Turn the reverse"} aria-valuemin={0} aria-valuemax={359} aria-valuenow={whole(deg)}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}>
        <Face piece={piece} side={side} turn={deg} />
      </div>
      <figcaption>
        {side === "front" ? "Front" : "Reverse"}
        <button className="text" onClick={() => to(Math.round((at.current + 90) / 90) * 90)}><Icon name="turn" size={18} />Quarter turn</button>
      </figcaption>
    </figure>
  );
}

/** Set the photos the right way up. onSave gets the photos as they should be stored. */
export default function Turner({ piece, onSave, onClose }) {
  const [photos, setPhotos] = useState(piece.photos);
  const sides = ["front", "back"].filter((s) => photos[s]);
  const turn = (s) => (deg) => setPhotos((was) => ({ ...was, [s]: { ...was[s], turn: deg } }));
  const [swaps, setSwaps] = useState(0);
  return (
    <Sheet title="Rotate" onClose={onClose}
      foot={<button className="act" onClick={() => onSave(sides.map((s) => ({ ...photos[s], side: s })))}><Icon name="check" />Done</button>}>
      <p className="hint">{piece.kind === "bill" ? "Swipe a side to turn it the other way up." : "Swipe round a side to turn it."}</p>
      <div className={`dishes ${piece.kind}`}>
        {sides.map((s) => <Dish key={`${s}${swaps}`} piece={{ ...piece, photos }} side={s} turn={photos[s].turn || 0} onTurn={turn(s)} />)}
      </div>
      {sides.length === 2 && <button className="text" onClick={() => { setPhotos({ front: photos.back, back: photos.front }); setSwaps(swaps + 1); }}><Icon name="swap" size={18} />Swap front and reverse</button>}
    </Sheet>
  );
}
