import { useEffect, useMemo, useRef, useState } from "react";
import { fight } from "../game/battle.js";
import { hash } from "../game/rng.js";
import { newRun, openShop } from "../game/run.js";
import * as net from "../lib/net.js";
import { loadMatch, saveMatch } from "../lib/store.js";
import Battle from "./Battle.jsx";
import { FACES, Score, VS_GOAL } from "./Couch.jsx";
import Scene, { placeFor } from "./Scene.jsx";
import { DeckPicker } from "./Setup.jsx";
import Shop from "./Shop.jsx";
import { Button, Page, Sticker } from "./bits.jsx";

const EMOTES = ["😂", "😱", "😎", "😭", "🔥", "👏"];
const side = (me) => (me === 0 ? "h" : "g");
const fightSeed = (d, r) => hash(`${d.seed}:fight:${r}`);
/** Score after `upto` rounds, replayed from the posted teams. */
function tally(d, upto) {
  const score = [0, 0];
  for (let r = 1; r <= upto && d.teams[`h${r}`] && d.teams[`g${r}`]; r += 1) { const w = fight(d.teams[`h${r}`], d.teams[`g${r}`], fightSeed(d, r)).winner; if (w >= 0) score[w] += 1; }
  return score;
}

const EmoteBar = ({ me, code }) => <div className="emotes">{EMOTES.map((e) => <Button key={e} className="btn-round" aria-label={`Send ${e}`} onClick={() => net.patchLobby(code, { [`emote_${side(me)}`]: { e, n: Date.now() } }).catch(() => undefined)}>{e}</Button>)}</div>;

function EmoteIn({ d, me }) {
  const theirs = d[`emote_${side(1 - me)}`];
  const [show, setShow] = useState(null);
  const last = useRef(theirs?.n || 0);
  useEffect(() => {
    if (!theirs || theirs.n === last.current) return undefined;
    last.current = theirs.n; setShow(theirs);
    const t = setTimeout(() => setShow(null), 2600);
    return () => clearTimeout(t);
  }, [theirs?.n]);
  return show && <Sticker key={show.n} e={show.e} className="emote-in" />;
}

function Match({ code, d, me, deck, book, onDiscover, onExit }) {
  const id = `${code}.${d.match}.${side(me)}`;
  const names = [d.host.name, d.guest.name];
  // Pick up from this device, else from the last team posted, else start fresh.
  const [st, setSt] = useState(() => {
    const saved = loadMatch(id);
    if (saved) return saved;
    const posted = d.runs[side(me)];
    if (posted) { const run = JSON.parse(posted); return { run, viewed: run.round - 1 }; }
    return null; // no deck yet
  });
  const [err, setErr] = useState("");
  useEffect(() => { if (st) saveMatch(id, st); }, [st]);
  const score = useMemo(() => tally(d, st?.viewed || 0), [d.seed, st?.viewed]);
  if (!st) return <DeckPicker initial={deck} book={book} go="Ready" onBack={onExit} onDone={(unlocked) => setSt({ run: newRun(hash(`${d.seed}:${me}`), { unlocked }), viewed: 0 })} />;
  const { run, viewed } = st;
  const r = run.round;
  const mineIn = Boolean(d.teams[side(me) + r]);
  const bothIn = Boolean(d.teams[`h${r}`] && d.teams[`g${r}`]);
  const post = (next) => {
    setErr("");
    net.patchLobby(code, { [`teams.${side(me)}${r}`]: next.team, [`runs.${side(me)}`]: JSON.stringify(next) }).catch(() => setErr("Couldn't send your team. Check your connection."));
  };

  if (score.includes(VS_GOAL)) {
    const w = score.indexOf(VS_GOAL);
    return <div className={`over ${w === me ? "won" : ""}`}><Scene place={placeFor(r)} /><div className="over-card">
      <Sticker e={w === me ? "👑" : "💥"} className="over-top" /><h1>{w === me ? "You win!" : `${names[w]} wins`}</h1><p>{score[w]} to {score[1 - w]}.</p>
      {me === 0 ? <Button tone="go" className="btn-big" onClick={() => net.rematch(code, d.match).catch(() => setErr("Couldn't start a rematch."))}>Rematch</Button> : <p>{names[0]} can start a rematch.</p>}
      {err && <p className="error">{err}</p>}
      <EmoteBar me={me} code={code} /><div className="row"><Button onClick={onExit}>Leave</Button></div></div></div>;
  }
  if (bothIn && viewed < r) {
    return <Battle key={r} mine={me} teams={[d.teams[`h${r}`], d.teams[`g${r}`]]} names={names.map((name, i) => ({ name, e: FACES[i] }))} seed={fightSeed(d, r)} round={r}
      onDone={() => setSt((s) => { const done = tally(d, r).includes(VS_GOAL); return { viewed: r, run: done ? s.run : openShop(s.run) }; })} />;
  }
  if (mineIn || st.sent === r) {
    return <div className="over"><Scene place={placeFor(r)} /><div className="over-card">
      <Sticker e="⏳" className="over-top wobble" /><h1>Waiting for {names[1 - me]}</h1><p>Your team is ready for round {r}.</p>
      {err && <><p className="error">{err}</p><Button tone="go" onClick={() => post(run)}>Try again</Button></>}
      <EmoteBar me={me} code={code} /><div className="row"><Button onClick={onExit}>Leave for now</Button></div></div></div>;
  }
  return <Shop key={r} run={run} book={book} onDiscover={onDiscover} onQuit={onExit} fightLabel="Ready!" hud={<Score score={score} names={names} />}
    onRun={(next) => setSt((s) => ({ ...s, run: next }))} onFight={(next) => { setSt((s) => ({ ...s, run: next, sent: r })); post(next); }} />;
}

export default function Online({ user, name, deck, book, onDiscover, onExit }) {
  const [code, setCode] = useState(null);
  const [d, setD] = useState(undefined);
  const [typed, setTyped] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState([]);
  const [copied, setCopied] = useState(false);
  useEffect(() => (user ? net.watchMyLobbies(user.uid, setMine) : undefined), [user]);
  useEffect(() => { setD(undefined); return code ? net.watchLobby(code, setD) : undefined; }, [code]);
  const attempt = async (fn) => {
    setErr(""); setBusy(true);
    try { setCode(await fn()); } catch (e) { setErr(e.code ? "Couldn't reach the server. Try again." : e.message); }
    setBusy(false);
  };

  if (!user) return <Page title="Online" onBack={onExit}><div className="card form"><p>Sign in to play a friend on another phone.</p><Button tone="go" className="btn-big" onClick={() => net.signIn().catch(() => setErr("Sign-in didn't finish."))}>Sign in with Google</Button>{err && <p className="error">{err}</p>}</div></Page>;

  const me = d ? (d.host.uid === user.uid ? 0 : d.guest?.uid === user.uid ? 1 : -1) : -1;
  if (code && d?.guest && me >= 0) return <><Match key={`${code}.${d.match}`} code={code} d={d} me={me} deck={deck} book={book} onDiscover={onDiscover} onExit={() => setCode(null)} /><EmoteIn d={d} me={me} /></>;
  if (code) {
    return <Page title="Online" onBack={() => setCode(null)}><div className="card form">
      {d === undefined ? <p>Loading…</p> : d === null ? <p>That match has closed.</p> : <>
        <p>Give your friend this code. The match starts when they join.</p><strong className="code">{code}</strong>
        <Button onClick={() => navigator.clipboard?.writeText(code).then(() => setCopied(true)).catch(() => undefined)}>{copied ? "Copied" : "Copy code"}</Button>
        <Button onClick={() => { net.deleteLobby(code).catch(() => undefined); setCode(null); }}>Close match</Button></>}
    </div></Page>;
  }
  return (
    <Page title="Online" onBack={onExit}>
      <div className="card form">
        <p>First to {VS_GOAL} wins. You both shop at the same time.</p>
        <Button tone="go" className="btn-big" disabled={busy} onClick={() => attempt(() => net.createLobby(user, name))}>New match</Button>
        <form className="join" onSubmit={(e) => { e.preventDefault(); if (typed) attempt(() => net.joinLobby(user, name, typed)); }}>
          <input value={typed} onChange={(e) => setTyped(net.cleanCode(e.target.value))} placeholder="Friend's code" aria-label="Friend's code" autoCapitalize="characters" autoComplete="off" />
          <button type="submit" className="btn btn-white" disabled={busy || !typed}>Join</button>
        </form>
        {err && <p className="error" role="alert">{err}</p>}
      </div>
      {mine.length > 0 && <div className="card form"><h2>Your matches</h2>{mine.slice(0, 8).map((l) => {
        const them = l.host.uid === user.uid ? l.guest?.name : l.host.name;
        return <Button key={l.code} className="btn-row" onClick={() => setCode(l.code)}><span>{them ? `vs ${them}` : "Waiting for a friend"}</span><small>{l.code}</small></Button>;
      })}</div>}
    </Page>
  );
}
