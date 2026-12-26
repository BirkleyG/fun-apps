import { useCallback, useEffect, useRef, useState } from "react";
import { DECK_SIZE, FIGHTERS, STARTERS, STICKERS } from "./game/data.js";
import { LEVELS, opponent } from "./game/bot.js";
import { findOpponent, packTeam } from "./game/past.js";
import { readName } from "./game/names.js";
import { hash, makeRng, randomSeed } from "./game/rng.js";
import { newRun, openShop } from "./game/run.js";
import * as net from "./lib/net.js";
import { play, setMuted } from "./lib/audio.js";
import { addPast, loadGame, loadPast, loadProfile, mergeProfiles, saveGame, saveProfile, today } from "./lib/store.js";
import Battle from "./ui/Battle.jsx";
import Book from "./ui/Book.jsx";
import Couch from "./ui/Couch.jsx";
import Online from "./ui/Online.jsx";
import Scene, { placeFor } from "./ui/Scene.jsx";
import { DeckPicker, NamePicker } from "./ui/Setup.jsx";
import Shop from "./ui/Shop.jsx";
import { Button, Page, Sticker, Thing } from "./ui/bits.jsx";

const GOAL = 7;
const MARK = { 1: "✅", 0: "🤝", "-1": "❌" };

const Hearts = ({ n, of }) => <span className="hearts" aria-label={`${n} hearts left`}>{Array.from({ length: of }, (_, i) => <svg key={i} viewBox="0 0 40 40" className={i < n ? "" : "lost"}><path d="M20 37C6 27 2 20 2 13 2 7 7 3 12 3c4 0 7 2 8 5 1-3 4-5 8-5 5 0 10 4 10 10 0 7-4 14-18 24Z" /></svg>)}</span>;

function coachFor(run) {
  const n = run.team.filter(Boolean).length;
  if (run.round === 1) {
    if (!n) return "Drag a fighter up to your team. Or tap it, then tap a spot.";
    if (run.unlocked.length <= 6 && run.shop.some((o) => o?.id === "fire") && run.coins >= 3) return "See the spark on Fire? Drop it on the snake and find out.";
    if (run.coins >= 3) return "Keep shopping. The fighter on the right goes first, so make it a tough one.";
    return "Out of coins? Hit Fight! Your team battles on its own.";
  }
  if (run.round === 2) return "The tags up top count your archetypes. Two of a kind is the first boost, so build around a few.";
  if (run.round === 3) return "What you smash can now turn up in the shop. Smash two of the same tier to climb another.";
  if (run.round === 4) return "Two of the same emoji level up. Nothing is lost: stats always add together.";
  if (run.round === 5) return "Like something you can't afford? Tap it and freeze it for next round.";
  return null;
}

function startSolo(mode, level, deck, first) {
  const seed = mode === "daily" ? hash(`daily:${today()}`) : randomSeed();
  // The daily hands everyone the same deck, shop and opponents.
  const run = newRun(seed, { unlocked: mode === "daily" ? makeRng(seed).some(STARTERS, DECK_SIZE) : deck });
  if (first && deck.includes("snake")) { run.shop[0] = { id: "snake", frozen: false }; run.shop[4] = { id: "fire", frozen: false }; }
  return { mode, level, seed, day: mode === "daily" ? today() : null, run, wins: 0, hearts: LEVELS[level].hearts, hist: [], met: [], phase: "shop" };
}

function Menu({ me, profile, user, game, onStart, onResume, go, onMute }) {
  const [level, setLevel] = useState(profile.runs ? "normal" : "chill");
  const [demo, setDemo] = useState(0);
  const demos = [["🐍", "🔥", "🐲"], ["🐶", "🐝", "🐻"], ["🐢", "🦔", "🦀"], ["👻", "🔥", "🎃"], ["🐣", "🐸", "🦆"], ["🐝", "🐢", "🐞"]];
  useEffect(() => { const t = setInterval(() => setDemo((d) => (d + 1) % demos.length), 2600); return () => clearInterval(t); }, []);
  const [a, b, c] = demos[demo];
  const daily = profile.daily[today()];
  return (
    <div className="menu">
      <Scene place={0} />
      <div className="menu-tools">
        <Button className="btn-round" onClick={onMute} aria-label={profile.muted ? "Turn sound on" : "Turn sound off"}>{profile.muted ? "🔇" : "🔊"}</Button>
        <Button className="me" onClick={() => go("name")} aria-label={`You are ${me.name}. Change name`}><Sticker e={me.e} />{me.name}</Button>
        {net.online && (user
          ? <Button onClick={() => net.signOutUser().catch(() => undefined)}>Sign out</Button>
          : <Button onClick={() => net.signIn().catch(() => undefined)}>Sign in</Button>)}
      </div>
      <h1 className="logo"><span>Emoji</span><span>Battle</span></h1>
      <div className="demo" key={demo} aria-hidden="true"><Sticker e={a} className="demo-a" /><Sticker e={b} className="demo-b" /><Sticker e={c} className="demo-c" /></div>
      <div className="menu-sheet">
        {game ? (
          <div className="menu-main">
            <Button tone="go" className="btn-big" onClick={onResume}>Keep playing</Button>
            <p className="menu-note">{game.mode === "daily" ? "Daily battle" : LEVELS[game.level].name}, round {game.run.round}, {game.wins} of {GOAL} wins. <button type="button" className="link" onClick={() => onResume("drop")}>Give up and start over</button></p>
          </div>
        ) : (
          <div className="menu-main">
            <div className="levels" role="radiogroup" aria-label="Difficulty">
              {Object.entries(LEVELS).map(([id, l]) => (
                <button type="button" key={id} role="radio" aria-checked={level === id} className={level === id ? "on" : ""} onClick={() => { play("tap"); setLevel(id); }}>
                  {l.name}{profile.crowns[id] > 0 && <small>👑{profile.crowns[id]}</small>}
                </button>
              ))}
            </div>
            <Button tone="go" className="btn-big" onClick={() => onStart("solo", level)}>Play</Button>
            {net.online && !user && <p className="menu-note">Sign in to fight teams other players built.</p>}
          </div>
        )}
        <div className="menu-more">
          {!game && <Button onClick={() => onStart("daily", "normal")}><Sticker e="📅" />Daily{daily && <small>{daily.wins} wins</small>}</Button>}
          <Button onClick={() => go("couch")}><Sticker e="🛋️" />Same phone</Button>
          {net.online && <Button onClick={() => go("online")}><Sticker e="🌐" />Online</Button>}
          <Button onClick={() => go("book")}><Sticker e="📒" />Album<small>{profile.stickers.length}/{STICKERS.length}</small></Button>
        </div>
      </div>
    </div>
  );
}

function GameOver({ game, best, onAgain, onMenu }) {
  const won = game.wins >= GOAL;
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const text = [`Emoji Battle ${game.mode === "daily" ? `daily ${game.day}` : LEVELS[game.level].name}`, `${won ? "👑" : "💥"} ${game.wins}/${GOAL} wins`, game.hist.map((h) => MARK[h.r]).join(""), game.run.team.filter(Boolean).map((u) => FIGHTERS[u.id].e).join("")].join("\n");
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setCopied(true); }
    } catch { /* cancelled */ }
  };
  return (
    <div className={`over ${won ? "won" : ""}`}>
      <Scene place={placeFor(game.run.round)} />
      <div className="over-card">
        <Sticker e={won ? "👑" : "💥"} className="over-top" />
        <h1>{won ? "You did it!" : "Out of hearts"}</h1>
        <p>{won ? `Seven wins on ${LEVELS[game.level].name}.` : `You won ${game.wins} of the ${GOAL} you needed.`}{best && game.mode === "daily" && ` First try today: ${best.wins} wins.`}</p>
        <div className="over-team">{game.run.team.filter(Boolean).map((u) => <Thing key={u.uid} id={u.id} />)}</div>
        <ol className="hist">{game.hist.map((h, i) => <li key={i} className={h.r > 0 ? "w" : h.r < 0 ? "l" : ""} title={h.name}><Sticker e={h.e} name={`${h.name}, ${h.r > 0 ? "won" : h.r < 0 ? "lost" : "draw"}`} /></li>)}</ol>
        <Button tone="go" className="btn-big" onClick={onAgain}>Play again</Button>
        <div className="row"><Button onClick={share}>{copied ? "Copied" : "Share"}</Button><Button onClick={onMenu}>Menu</Button></div>
      </div>
    </div>
  );
}

export default function App() {
  const [profile, setProfile] = useState(loadProfile);
  const [game, setGame] = useState(loadGame);
  const [screen, setScreen] = useState("menu");
  const [user, setUser] = useState(null);
  const synced = useRef(false);

  useEffect(() => net.watchUser(setUser), []);
  useEffect(() => { setMuted(profile.muted); saveProfile(profile); }, [profile]);
  useEffect(() => { saveGame(game && game.phase !== "over" ? game : null); }, [game]);

  // Signed in: fold cloud progress into this device's, then keep the cloud up to date.
  useEffect(() => {
    synced.current = false;
    if (!user) return undefined;
    let live = true;
    net.pullProfile(user.uid).then((cloud) => { if (live) { synced.current = true; setProfile((p) => ({ ...mergeProfiles(p, cloud) })); } }).catch(() => undefined);
    return () => { live = false; };
  }, [user]);
  useEffect(() => { if (user && synced.current) net.pushProfile(user.uid, profile).catch(() => undefined); }, [user, profile]);

  const discover = useCallback((id) => setProfile((p) => (p.stickers.includes(id) ? p : { ...p, stickers: [...p.stickers, id] })), []);
  const [picking, setPicking] = useState(null); // difficulty waiting for a deck
  const start = (mode, level) => {
    if (mode === "daily") { setGame(startSolo(mode, level)); setScreen("solo"); } else { setPicking(level); setScreen("deck"); }
  };
  const withDeck = (deck) => { setProfile((p) => ({ ...p, deck })); setGame(startSolo("solo", picking, deck, profile.runs === 0)); setScreen("solo"); };
  const me = readName(profile.name);

  // Fetch other players' teams for this round while you shop.
  const pool = useRef({ round: 0, teams: [] });
  const shopping = screen === "solo" && game?.mode === "solo" && game.phase === "shop" ? game.run.round : 0;
  useEffect(() => {
    if (!shopping || !user) return undefined;
    let live = true;
    net.pullPast(user.uid, shopping).then((teams) => { if (live) pool.current = { round: shopping, teams }; }).catch(() => undefined);
    return () => { live = false; };
  }, [shopping, user]);

  const meet = (run) => {
    const { round } = run;
    const boss = game.wins === GOAL - 1;
    const own = loadPast(round);
    const theirs = pool.current.round === round ? pool.current.teams : [];
    const foe = game.mode === "daily" ? opponent(game.seed, round, game.level, boss)
      : findOpponent({ seed: game.seed, round, level: game.level, boss, met: game.met, pool: [...theirs, ...own.map((t) => ({ ...t, own: true }))] });
    const kept = addPast(round, { key: String(game.seed), name: me.name, team: packTeam(run.team) });
    if (user) net.sharePast(user.uid, round, kept).catch(() => undefined);
    setGame({ ...game, run, phase: "battle", foe, met: foe.key ? [...game.met, foe.key] : game.met });
  };

  const finishBattle = (winner) => {
    const foe = game.foe;
    const r = winner === 0 ? 1 : winner === 1 ? -1 : 0;
    const wins = game.wins + (r > 0 ? 1 : 0);
    const hearts = game.hearts - (r < 0 ? 1 : 0);
    const next = { ...game, wins, hearts, hist: [...game.hist, { r, e: foe.e, name: foe.name }], foe: null };
    if (wins >= GOAL || hearts <= 0) {
      setGame({ ...next, phase: "over" });
      setProfile((p) => ({
        ...p, runs: p.runs + 1,
        crowns: wins >= GOAL && game.mode === "solo" ? { ...p.crowns, [game.level]: p.crowns[game.level] + 1 } : p.crowns,
        daily: game.mode === "daily" && !p.daily[game.day] ? { ...p.daily, [game.day]: { wins } } : p.daily,
      }));
    } else setGame({ ...next, phase: "shop", run: openShop(game.run) });
  };

  if (!me) return <NamePicker onPick={(name) => setProfile((p) => ({ ...p, name }))} />;
  if (screen === "name") return <NamePicker current={me.name} onBack={() => setScreen("menu")} onPick={(name) => { setProfile((p) => ({ ...p, name })); setScreen("menu"); }} />;
  if (screen === "deck") return <DeckPicker key={picking} initial={profile.deck} onBack={() => setScreen("menu")} onDone={withDeck} />;
  if (screen === "book") return <Book book={profile.stickers} onBack={() => setScreen("menu")} />;
  if (screen === "couch") return <Couch book={profile.stickers} onDiscover={discover} onExit={() => setScreen("menu")} />;
  if (screen === "online") return <Online user={user} name={me.name} deck={profile.deck} book={profile.stickers} onDiscover={discover} onExit={() => setScreen("menu")} />;
  if (screen === "solo" && game) {
    if (game.phase === "over") return <GameOver game={game} best={profile.daily[game.day]} onAgain={() => start(game.mode, game.level)} onMenu={() => { setGame(null); setScreen("menu"); }} />;
    if (game.phase === "battle") {
      const last = (w) => {
        const wins = game.wins + (w === 0 ? 1 : 0); const hearts = game.hearts - (w === 1 ? 1 : 0);
        if (w < 0) return "A draw. Nobody loses a heart.";
        if (w === 0) return wins >= GOAL ? "That's the crown." : wins === GOAL - 1 ? "One more win. Next up is a boss." : `${wins} of ${GOAL} wins.`;
        return hearts ? `${hearts} heart${hearts === 1 ? "" : "s"} left.` : "That was your last heart.";
      };
      return <Battle key={game.run.round} teams={[game.run.team, game.foe.team]} names={[me, game.foe]} seed={hash(`${game.seed}:fight:${game.run.round}`)} round={game.run.round} onDone={finishBattle} line={last} />;
    }
    const hud = <><Hearts n={game.hearts} of={LEVELS[game.level].hearts} /><span className="wins" aria-label={`${game.wins} of ${GOAL} wins`}>👑 {game.wins}/{GOAL}</span></>;
    return (
      <Shop key={game.run.round} run={game.run} onRun={(run) => setGame((g) => ({ ...g, run }))} hud={hud} book={profile.stickers} onDiscover={discover} onQuit={() => setScreen("menu")}
        coach={profile.runs === 0 ? coachFor(game.run) : null}
        onFight={meet} />
    );
  }
  return <Menu me={me} profile={profile} user={user} game={game && game.phase !== "over" ? game : null} onStart={start} go={setScreen}
    onResume={(x) => { if (x === "drop") setGame(null); else setScreen("solo"); }} onMute={() => setProfile((p) => ({ ...p, muted: !p.muted }))} />;
}
