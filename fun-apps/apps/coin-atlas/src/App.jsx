import { flushSync } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { auth, configured, provider } from "./firebase";
import { Pushed } from "./components/motion";
import { Icon } from "./components/ui";
import { sampleGuess } from "./data/sample";
import Globe from "./globe/Globe";
import { anotherFact, canAsk, cleanGuess, describe, identify } from "./lib/identify";
import { formToItem, issuerFields, issuerFromKey, milestone, pastHeld, photosOf, summary, territories, toPieces, uid, upright } from "./lib/pieces";
import { MOMENTS, START, momentFor, statesAt } from "./lib/history";
import { HIST_BY_ID } from "./data/historical";
import { PIGMENTS } from "./globe/world";
import { setPrefs, usePrefs } from "./lib/prefs";
import { cloudStore, sampleStore } from "./lib/store";
import Cabinet from "./screens/Cabinet";
import Camera from "./screens/Camera";
import Country from "./screens/Country";
import Home from "./screens/Home";
import Item from "./screens/Item";
import Review, { formFor } from "./screens/Review";
import Settings from "./screens/Settings";
import Stats from "./screens/Stats";

const NOTHING = new Map();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Where the globe sits behind each screen.
const LAYOUTS = {
  home: (w, h) => ({ cx: w / 2, cy: h * 0.47, r: Math.min(w * 0.43, h * 0.29) }),
  country: (w, h) => (w > 860 ? { cx: (w - 440) / 2, cy: h / 2, r: Math.min((w - 440) * 0.42, h * 0.4) } : { cx: w / 2, cy: h * 0.205, r: Math.min(w * 0.42, h * 0.17) }),
  review: (w, h) => ({ cx: w / 2, cy: h * 0.185, r: Math.min(w * 0.4, h * 0.112) }),
  door: (w, h) => ({ cx: w / 2, cy: h * 0.36, r: Math.min(w * 0.43, h * 0.27) }),
};

/** Storage switched off or full must not cost anyone a scan: keep a small copy in the record itself. */
async function shrink(data, max = 560) {
  const img = new Image();
  img.src = data;
  await img.decode();
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement("canvas"), { width: img.width * k, height: img.height * k });
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.8);
}
/** Prefer sending bytes to an agent; fall back to the link when the browser may not read the file. */
async function bytes(url) {
  if (!url || url.startsWith("data:")) return url;
  try {
    const blob = await (await fetch(url)).blob();
    return await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
  } catch { return url; }
}

export default function App() {
  const [user, setUser] = useState(undefined);
  const [sample, setSample] = useState(() => new URLSearchParams(window.location.search).has("sample"));
  useEffect(() => {
    if (!configured) { setUser(null); return undefined; }
    return onAuthStateChanged(auth, setUser);
  }, []);
  const store = useMemo(() => (sample ? sampleStore() : user ? cloudStore(user) : null), [sample, user]);
  return <Atlas key={store ? (sample ? "sample" : user.uid) : "door"} store={store} checking={user === undefined && !sample}
    onSample={() => setSample(true)} onLeave={() => (sample ? setSample(false) : signOut(auth))} />;
}

function Door({ checking, onSample }) {
  const [error, setError] = useState("");
  const enter = () => signInWithPopup(auth, provider).catch((e) => {
    if (!/popup-closed|cancelled-popup/.test(e.code || "")) setError(e.code === "auth/popup-blocked" ? "The browser blocked the sign-in window. Allow pop-ups and try again." : "Sign-in did not go through. Try again.");
  });
  return (
    <div className="door">
      <div>
        <h1>Coin Atlas</h1>
        <p>A family collection of coins and banknotes, painted onto the world they came from.</p>
        {!checking && (
          <>
            {configured && <button className="act" onClick={enter}>Sign in with Google</button>}
            <button className={configured ? "act ghost" : "act"} onClick={onSample}>Look around a sample cabinet</button>
          </>
        )}
        {error && <p className="alert" role="alert">{error}</p>}
      </div>
    </div>
  );
}

function Atlas({ store, checking, onSample, onLeave }) {
  const saved = usePrefs();
  // The sample cabinet has no sign-in to show Devon, so its own pretend agent answers there.
  const prefs = useMemo(() => (store?.sample && saved.agent === "devon" ? { ...saved, agent: "off" } : saved), [store, saved]);
  const [data, setData] = useState({ entries: [], people: [], loaded: false, error: null });
  const [screen, setScreen] = useState("home"); // home | cabinet | stats | review | camera | settings
  const [country, setCountry] = useState(null); // "country:276" or "historical:yugoslavia"
  const [past, setPast] = useState(false); // which map: today, or a moment in history
  const [moment, setMoment] = useState(START);
  const [filing, setFiling] = useState(null); // while reviewing, the moment the last piece belongs to
  const [open, setOpen] = useState(null);
  const [shoot, setShoot] = useState({}); // what the camera is for
  const [incoming, setIncoming] = useState(0);
  const [filed, setFiled] = useState(0);
  const [toast, setToast] = useState(null);
  const [honour, setHonour] = useState(null);
  const globe = useRef(null);
  const base = useRef(null);
  const [covered, setCovered] = useState(false); // something opaque is fully over the base screen
  const origin = useRef(null); // the coin that was tapped, so it can fly to the stage and back
  const seen = useRef(new Set()); // tabs stay alive once visited, scroll position and all
  if (screen === "cabinet" || screen === "stats") seen.current.add(screen);
  const busy = useRef(new Map()); // entry → the asking that counts; an older one that answers late is ignored
  const mine = useRef(new Set()); // pieces someone else scanned that this phone has photographed again
  const [sending, setSending] = useState({}); // entry → new photos, shown at once while they are saved
  const [, bump] = useState(0);
  const scanned = useRef(0);

  useEffect(() => store?.watch(setData), [store]);
  const { pieces, queue } = useMemo(() => {
    const all = toPieces(data.entries.map((e) => {
      const s = sending[e.id];
      if (!s) return e;
      return { ...e, ...(e.status === "review" ? { guess: null, agent: null } : {}), items: e.items.map((i) => (i.id === s.itemId ? { ...i, photos: s.photos } : i)) };
    }));
    // A queue agent writes straight to the database, so its answers are checked on the way in.
    all.queue = all.queue.map((p) => {
      if (sending[p.entryId]) return { ...p, sending: true };
      if (!p.guess) return p;
      try { const guess = cleanGuess(p.guess); return { ...p, guess, photos: upright(p.photos, guess) }; } catch (e) { return { ...p, guess: null, agent: { status: "failed", error: e.message } }; }
    });
    return all;
  }, [data.entries, sending]);
  const sum = useMemo(() => summary(pieces), [pieces]);
  const lit = useMemo(() => (pieces.length ? territories(pieces) : NOTHING), [pieces]);
  const held = useMemo(() => pastHeld(pieces), [pieces]);
  const [type, stateId] = (screen === "home" && country ? country : "").split(":");
  const then = screen === "review" ? filing : type === "historical" ? momentFor(stateId, moment) : type === "country" ? null : past ? moment : null;
  const map = useMemo(() => {
    if (then === null) return { lit, regions: [...held.keys()].filter((id) => HIST_BY_ID.has(id)).map((id) => ({ id, held: true })), past: false, key: "today" };
    const regions = statesAt(then).map((h) => ({ id: h.id, held: held.has(h.id) }));
    const paint = new Map();
    statesAt(then).filter((h) => held.has(h.id) && !h.part).forEach((h) => h.applies.forEach((id) => paint.set(id, { hex: PIGMENTS[h.paint].hex })));
    return { lit: paint, regions, past: true, key: MOMENTS[then] };
  }, [then, lit, held]);
  const now = useRef({});
  now.current = { pieces, sum, prefs, queue, entries: data.entries };
  const item = open && pieces.find((p) => p.key === open);

  const say = useCallback((text) => setToast({ text, id: uid() }), []);
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), 5000); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { if (!honour) return undefined; const t = setTimeout(() => setHonour(null), 4200); return () => clearTimeout(t); }, [honour]);
  useEffect(() => { if (data.error) say(data.error); }, [data.error, say]);

  /* ---------- identification ---------- */
  const askFor = useCallback(async (p, said = p.entry.said) => {
    if (busy.current.has(p.entryId)) return;
    const turn = {};
    busy.current.set(p.entryId, turn);
    const still = () => busy.current.get(p.entryId) === turn && now.current.queue.some((q) => q.entryId === p.entryId);
    bump((n) => n + 1);
    try {
      let guess;
      if (store.sample && !canAsk(now.current.prefs)) {
        await wait(900 + Math.random() * 900);
        guess = p.entry.sampleIndex === undefined ? null : sampleGuess(p.entry.sampleIndex);
        if (!guess) throw new Error("The sample agent only knows the sample coins. Describe this one yourself.");
      } else {
        const [front, back] = await Promise.all([bytes(p.photos.front?.url), bytes(p.photos.back?.url)]);
        const known = { ...(p.kind === "bill" ? { kind: "banknote" } : {}), ...(said ? { owner_says: said } : {}) };
        guess = await identify(now.current.prefs, { front, back }, Object.keys(known).length ? known : null);
      }
      if (still()) await store.patch(p.entryId, { guess, agent: { status: "done" } });
    } catch (e) {
      if (!still()) return;
      if (p.guess) say(`${e.message} The first answer still stands.`);
      else await store.patch(p.entryId, { agent: { status: "failed", error: e.message } }).catch(() => undefined);
    } finally {
      if (busy.current.get(p.entryId) === turn) busy.current.delete(p.entryId);
      bump((n) => n + 1);
    }
  }, [store, say]);

  const ours = (p) => p.byId === store.me.id || mine.current.has(p.entryId);
  const able = canAsk(prefs) || (!!store?.sample && prefs.agent !== "inbox");
  useEffect(() => {
    if (!able) return;
    // Each phone looks after the pieces it scanned, a few at a time.
    queue.filter((p) => !p.guess && !p.sending && !p.agent?.error && ours(p) && !busy.current.has(p.entryId))
      .slice(0, Math.max(0, 3 - busy.current.size)).forEach((p) => askFor(p));
  });
  const isWaiting = (p) => p.sending || busy.current.has(p.entryId) || (!p.guess && ((able && !p.agent?.error && ours(p)) || (p.agent?.status === "waiting" && !p.agent.error)));

  /** Ask again about a piece in review, with what the owner knows. Until a new answer comes the old one is kept. */
  const again = (p, said) => {
    const queued = prefs.agent === "inbox";
    if ((p.entry.said || "") !== said || queued) store.patch(p.entryId, { said, ...(queued ? { guess: null, agent: { status: "waiting" } } : {}) }).catch(() => undefined);
    if (!queued) askFor(p, said);
  };
  const worth = (g) => (g.value_high_usd === null && g.value_low_usd === null ? null : { low: g.value_low_usd ?? g.value_high_usd, high: g.value_high_usd ?? g.value_low_usd, basis: g.value_basis, confidence: g.value_confidence });
  const agent = canAsk(prefs) && {
    /** A fresh estimate and story for a piece in the cabinet. What it is, and the owner's notes, stay as they are. */
    async again(p, stored) {
      const [front, back] = await Promise.all([bytes(p.photos.front?.url), bytes(p.photos.back?.url)]);
      const g = await identify(prefs, { front, back }, describe(p));
      const photos = photosOf({ photos: upright(p.photos, g) });
      return { ...stored, metal: p.metal || g.metal, weight: p.weight ?? g.weight_g, diameter: p.diameter ?? g.diameter_mm, blurb: g.blurb || p.blurb, value: worth(g) || p.value, ...(photos.length ? { photos } : {}) };
    },
    async research(p, stored) {
      const [front, back] = await Promise.all([bytes(p.photos.front?.url), bytes(p.photos.back?.url)]);
      const g = await identify(prefs, { front, back }, describe(p));
      // Only ever fills blanks; what a person wrote stays.
      return {
        ...stored, year: p.year || g.year, circa: p.year ? p.circa : g.year_is_approximate, metal: p.metal || g.metal,
        weight: p.weight ?? g.weight_g, diameter: p.diameter ?? g.diameter_mm, blurb: p.blurb || g.blurb,
        value: p.value || worth(g),
      };
    },
    fact: (p) => anotherFact(prefs, p),
  };

  /* ---------- taking photos in ---------- */
  const save = async (entryId, shot, side) => {
    if (!shot) return null;
    let photo;
    try { photo = await store.photo(entryId, shot.data, side); } catch { photo = { url: await shrink(shot.data), side }; }
    return { ...photo, round: shot.round };
  };
  const kindOf = (s) => (s.front?.bill || s.back?.bill ? "bill" : "coin");
  const intake = async (shots) => {
    const job = shoot;
    setShoot({});
    if (job.piece) { // a missing side, or a retake
      const p = job.piece;
      const inReview = p.entry.status === "review";
      setScreen(job.back);
      if (!inReview) setOpen(p.key);
      const fresh = job.purpose === "side" ? { [job.side]: shots[0].front } : shots[0];
      const stay = job.purpose === "side" ? photosOf(p).filter((x) => x.side !== job.side) : [];
      const kind = job.purpose === "side" ? p.kind : kindOf(shots[0]);
      // The new photos are on the card straight away, and it cannot be confirmed until they are safely saved. Otherwise the
      // old card could be filed meanwhile, and the photos would then bring the piece back into review as if it were new.
      const shown = ["front", "back"].filter((s) => fresh[s]).map((s) => ({ url: fresh[s].data, side: s, round: fresh[s].round }));
      setSending((m) => ({ ...m, [p.entryId]: { itemId: p.itemId, photos: [...stay, ...shown] } }));
      busy.current.delete(p.entryId);
      if (inReview) mine.current.add(p.entryId);
      let saved = [];
      try {
        saved = (await Promise.all(["front", "back"].map((s) => save(p.entryId, fresh[s], s)))).filter(Boolean);
        const entry = now.current.entries.find((e) => e.id === p.entryId); // as it is now, not as it was when the camera opened
        if (!entry) { store.forget(saved).catch(() => undefined); return; }
        const items = entry.items.map((i) => (i.id === p.itemId ? { ...i, type: entry.status === "review" ? kind : i.type, photos: [...stay, ...saved] } : i));
        await store.patch(p.entryId, { items, ...(entry.status === "review" ? { guess: null, agent: prefs.agent === "inbox" ? { status: "waiting" } : null } : {}) });
        if (job.purpose === "retake") store.forget(entry.items.find((i) => i.id === p.itemId)?.photos || []).catch(() => undefined);
      } catch {
        store.forget(saved).catch(() => undefined);
        say("The photo was not saved. Check the connection and try again.");
      } finally {
        setSending(({ [p.entryId]: _, ...rest }) => rest);
      }
      return;
    }
    setFiled(0); setFiling(null);
    setScreen("review");
    setIncoming((n) => n + shots.length);
    const single = shots.length === 1;
    const base = scanned.current;
    scanned.current += shots.length;
    let lost = 0;
    const todo = shots.map((s, i) => [s, i]);
    await Promise.all([0, 1, 2, 3].map(async () => {
      while (todo.length) {
        const [s, i] = todo.shift();
        const id = uid();
        try {
          const photos = (await Promise.all([save(id, s.front, "front"), save(id, s.back, "back")])).filter(Boolean);
          await store.put({
            id, status: "review", date: new Date(Date.now() + i).toISOString(),
            contributorId: store.me.id, contributorName: store.me.name, contributor: store.me.name,
            ...issuerFields(null), photos: [], guess: null, agent: prefs.agent === "inbox" ? { status: "waiting" } : null,
            items: [{ id: "a", type: kindOf(s), denomination: "", year: "", notes: "", photos }],
            ...(store.sample ? { sampleIndex: kindOf(s) === "bill" ? 15 + (single ? 0 : (base + i) % 6) : single ? 14 : (base + i) % 14 } : {}),
          });
        } catch { lost += 1; }
        setIncoming((n) => n - 1);
      }
    }));
    if (lost) say(`${lost} of ${shots.length} did not save. Check the connection and scan them again.`);
  };

  /* ---------- the payoff ---------- */
  const file = useCallback(async (p, form, from) => {
    const issuer = issuerFromKey(form.issuer);
    const who = data.people.find((x) => x.id === form.byId);
    const { status, guess, agent: _a, sampleIndex, said, ...entry } = p.entry;
    const next = {
      ...entry, ...issuerFields(issuer), ...(who ? { contributorId: who.id, contributorName: who.name, contributor: who.name } : {}),
      items: entry.items.map((i) => (i.id === p.itemId ? { ...formToItem(form, i), photos: photosOf(p) } : i)),
    };
    const before = now.current.sum;
    const after = summary([...now.current.pieces, { issuer, value: null }]);
    // A coin from a vanished state lands on the map of its own time.
    const era = issuer.type === "historical" && HIST_BY_ID.has(issuer.id) ? momentFor(issuer.id) : null;
    flushSync(() => setFiling(era));
    const landed = globe.current?.deposit({ ids: issuer.ids, home: issuer.home, from, region: era === null ? null : issuer.id });
    setFiled((n) => n + 1);
    const won = milestone(before, after, issuer);
    if (won) landed?.then(() => setTimeout(() => setHonour({ ...won, id: uid() }), 500));
    try { await store.put(next); } catch { setFiled((n) => n - 1); say(`${form.name} was not saved. It is still in the queue.`); }
  }, [data.people, store, say]);

  const fileAll = async (list) => {
    const gap = Math.min(650, 9000 / list.length);
    const turn = (p) => { const i = issuerFromKey(formFor(p).issuer); return i?.type === "historical" ? 1 + momentFor(i.id) : 0; };
    for (const p of [...list].sort((a, b) => turn(a) - turn(b))) {
      file(p, formFor(p), { x: window.innerWidth / 2, y: window.innerHeight * 0.55 });
      await wait(gap);
    }
  };

  const patchItem = (p, what) => store.patch(p.entryId, { items: p.entry.items.map((i) => (i.id === p.itemId ? { ...i, ...what } : i)) }).catch(() => say("Not saved. Check the connection and try again."));

  /* ---------- moving around ---------- */
  const goHome = useCallback(() => { setScreen("home"); setCountry(null); setOpen(null); globe.current?.reset(); }, []);
  const scan = (job = {}) => { setShoot({ purpose: "new", back: screen, ...job }); setOpen(null); setScreen("camera"); };
  const toCountry = (key) => { setOpen(null); setScreen("home"); setCountry(typeof key === "number" ? `country:${key}` : key); };

  const shownUnder = useRef("home");
  const place = !store ? "door" : (screen === "review" || (screen === "camera" && shoot.back === "review")) ? "review" : country ? "country" : "home";
  const over = screen === "settings" || screen === "camera";
  const under = over ? shownUnder.current : screen; // what a pushed screen sits on
  if (!over) shownUnder.current = screen;
  const visible = !store || (!covered && (under === "home" || under === "review"));
  const tabs = store && !(country && under === "home") && ["home", "cabinet", "stats"].includes(under);
  const toReview = () => { setFiled(0); setFiling(null); setScreen("review"); };
  const tab = (k) => { // the tab you are on goes back to the top, as on iOS
    if (k !== screen) { setScreen(k); return; }
    if (k === "home") goHome();
    else document.querySelector(".page:not(.away)")?.scrollTo({ top: 0, behavior: "smooth" });
  };
  const pick = (id) => { if (store && screen === "home") setCountry(id); };

  return (
    <div className={`app at-${place}`}>
      <div className="base" ref={base} inert={item || over ? "" : undefined}
        onClickCapture={(e) => { origin.current = e.target.closest("button")?.querySelector(".face:not(.none)") || null; }}>
        <Globe ref={globe} map={map} layout={LAYOUTS[place]} flat={!!store && prefs.flat && under === "home"} selected={under === "home" ? country : null}
          visible={visible} interactive={!!store && screen === "home" && !open} onPick={pick} />
        {!store && <Door checking={checking} onSample={onSample} />}
        {store && under === "home" && !country && (data.loaded
          ? <Home sum={sum} past={past} onPast={setPast} moment={moment} onMoment={setMoment} held={held} flat={prefs.flat} onFlat={() => setPrefs({ flat: !prefs.flat })} showValue={prefs.showValue} sample={store.sample} queue={queue.length}
              onSettings={() => setScreen("settings")} onScan={() => scan()} onReview={toReview} onSignIn={onLeave} />
          : <p className="opening">Opening the cabinet</p>)}
        {store && under === "home" && country && <Country place={country} onPlace={setCountry} pieces={pieces} showValue={prefs.showValue} onClose={goHome} onOpen={(p) => setOpen(p.key)} onScan={() => scan()} />}
        {store && seen.current.has("cabinet") && <Cabinet away={under !== "cabinet"} pieces={pieces} people={data.people} onOpen={(p) => setOpen(p.key)} onScan={() => scan()} />}
        {store && seen.current.has("stats") && <Stats away={under !== "stats"} pieces={pieces} showValue={prefs.showValue} onOpen={(p) => setOpen(p.key)} onCountry={toCountry} />}
        {under === "review" && <Review queue={queue} incoming={incoming} filed={filed} people={data.people} showValue={prefs.showValue} isWaiting={isWaiting} canAsk={able}
          onAsk={askFor} onFile={file} onFileAll={fileAll} onClose={goHome} onScan={() => scan()}
          onDiscard={(p) => store.remove(p.entryId).then(() => { store.forget(p.entry.items.flatMap((i) => i.photos || [])).catch(() => undefined); }).catch(() => say("Not removed. Check the connection."))}
          onAgain={again} onTurn={(p, photos) => patchItem(p, { photos })}
          onRetake={(p, said) => { if (said !== undefined && said !== (p.entry.said || "")) store.patch(p.entryId, { said }).catch(() => undefined); scan({ purpose: "retake", piece: p, back: "review" }); }} />}
        {tabs && (
          <nav className="tabs">
            {[["home", "atlas", "Atlas"], ["cabinet", "cabinet", "Cabinet"]].map(([k, i, l]) => <button key={k} aria-current={under === k ? "page" : undefined} onClick={() => tab(k)}><Icon name={i} />{l}</button>)}
            <button className="scan" onClick={() => scan()}><Icon name="scan" size={28} />Scan</button>
            <button onClick={toReview}><Icon name="review" />Review{queue.length > 0 && <b>{queue.length}</b>}</button>
            <button aria-current={under === "stats" ? "page" : undefined} onClick={() => tab("stats")}><Icon name="stats" />Stats</button>
          </nav>
        )}
      </div>

      {screen === "settings" && (
        <Pushed key="settings" base={base} onCover={setCovered} onClose={goHome}>
          {(leave) => <Settings sample={store.sample} me={store.me} pieces={pieces} onClose={leave} onSignOut={onLeave} />}
        </Pushed>
      )}
      {item && !over && (
        <Pushed key={item.key} base={base} origin={origin.current} onCover={setCovered} onClose={() => setOpen(null)}>
          {(leave) => <Item piece={item} people={data.people} store={store} agent={agent} say={say} showValue={prefs.showValue} onClose={leave} onCountry={toCountry}
            onRetake={() => scan({ purpose: "retake", piece: item })}
            onAddSide={() => { const side = item.photos.front ? "back" : "front"; scan({ purpose: "side", side, piece: item, hint: side === "back" ? "Photograph the reverse" : "Photograph the front" }); }} />}
        </Pushed>
      )}
      {screen === "camera" && (
        <Pushed key="camera" mode="up" base={base} onCover={setCovered}
          onClose={() => { setScreen(shoot.back || "home"); if (shoot.piece && shoot.piece.entry.status !== "review") setOpen(shoot.piece.key); setShoot({}); }}>
          {(leave) => <Camera sample={store.sample} purpose={shoot.purpose} hint={shoot.hint} kind={shoot.piece?.kind} onDone={intake} onClose={leave} />}
        </Pushed>
      )}
      {honour && <div className="honour" role="status" key={honour.id}><b>{honour.title}</b><span>{honour.text}</span></div>}
      {toast && <div className="toast" role="status" key={toast.id}>{toast.text}</div>}
    </div>
  );
}
