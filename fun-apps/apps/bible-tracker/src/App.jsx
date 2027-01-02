import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getRedirectResult, onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db, signIn } from "./firebase";
import { getBook } from "./data/books";
import { todayStr } from "./lib/dates";
import { isGoalComplete, normalizeReadings } from "./lib/plans";
import { readTodayCount, streaksFromDates } from "./lib/stats";
import { playChoir } from "./lib/choir";
import { markReadToday } from "./lib/reminders";
import { ArtProvider, artUrl, BookArt } from "./lib/assets";
import { botanicalArt, bookTheme } from "./art/bookArt";
import { Icon } from "./components/Icon";
import { InstallButton } from "./components/Install";
import { Confetti } from "./components/Confetti";
import { Sheet, Toast } from "./components/ui";
import { LogReading, NewPlan } from "./components/NewPlan";
import { BibleWrapped } from "./components/BibleWrapped";
import Reading from "./pages/Reading";
import Analytics from "./pages/Analytics";
import Discoveries from "./pages/Discoveries";
import Settings from "./pages/Settings";
import Friends from "./pages/Friends";
import Feed from "./pages/Feed";
import { captureInvite, clearInvite, InviteSheet, NudgeBanner, pendingInvite, ThoughtPrompt, ThoughtSheet } from "./components/social";
import { useSocial } from "./lib/useSocial";
import { Journal, ReflectSheet, VerseDock } from "./components/reflect";
import { shouldAsk } from "./lib/reflect";
import { useJournal } from "./lib/useJournal";

const appDocRef = (uid) => doc(db, "users", uid, "apps", "bible-tracker");
const DEFAULT_SETTINGS = { theme: "light", crossGoalSharing: false, autoScroll: true, audio: true, translation: "ESV", shareReading: true, versePrompt: true, shareNotes: true };
const ASK_DELAY = 1400; // after the confetti; restarts while chapters are still being ticked off
captureInvite();

function useResolvedTheme(pref) {
  const [sys, setSys] = useState(() => window.matchMedia?.("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const on = (e) => setSys(e.matches);
    mq?.addEventListener?.("change", on);
    return () => mq?.removeEventListener?.("change", on);
  }, []);
  const mode = pref === "system" ? (sys ? "dark" : "light") : pref === "dark" ? "dark" : "light";
  useEffect(() => { try { localStorage.setItem("bt-theme", JSON.stringify(pref)); } catch { /* ignore */ } }, [pref]);
  useEffect(() => {
    document.documentElement.dataset.theme = mode;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", mode === "dark" ? "#0e1410" : "#f1eee1");
  }, [mode]);
  return mode;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState("");
  const [goals, setGoals] = useState([]);
  const [activeGoalId, setActiveGoalId] = useState(null);
  const [randomReadings, setRandomReadings] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loadState, setLoadState] = useState("idle"); // idle | loading | ready | error
  const [saveState, setSaveState] = useState("idle");
  const [page, setPage] = useState(() => (new URLSearchParams(location.search).has("install") ? "settings" : "main"));
  const [sheet, setSheet] = useState(null); // newPlan | log | plans | wrapped
  const [confetti, setConfetti] = useState(null);
  const [celebrate, setCelebrate] = useState(null);
  const [toast, setToast] = useState(null);
  const saveTimer = useRef(null);
  const pending = useRef(null);
  const markedDay = useRef(null);
  const contentRef = useRef(null);
  const [insight, setInsight] = useState("stats"); // stats | discoveries | journal
  const [ask, setAsk] = useState(null); // chapter offered the favorite-verse card
  const [reflect, setReflect] = useState(null); // { chapter, verse } open in the editor
  const askTimer = useRef(null);
  const askDirty = useRef(false);
  const [prompt, setPrompt] = useState(null); // chapter just read, offered for a thought
  const [writing, setWriting] = useState(null);
  const [invite, setInvite] = useState(pendingInvite);
  const social = useSocial(user, loadState === "ready", settings.shareReading !== false);
  const journal = useJournal(user);
  // Latest readings for undo buttons created during an earlier render.
  const readingsRef = useRef({ goals, randomReadings });
  readingsRef.current = { goals, randomReadings };

  const mode = useResolvedTheme(settings.theme);
  const showToast = useCallback((text, action, ms) => setToast({ id: Date.now(), text, action, ms }), []);
  const clearToast = useCallback(() => setToast(null), []);

  // ── auth ──
  useEffect(() => {
    getRedirectResult(auth).catch((e) => setAuthError(e?.message || "Sign-in failed"));
    return onAuthStateChanged(auth, (u) => { setUser(u); setAuthReady(true); });
  }, []);

  // ── load ──
  const load = useCallback(async (uid) => {
    setLoadState("loading");
    try {
      const snap = await getDoc(appDocRef(uid));
      const data = snap.exists() ? snap.data() : {};
      setGoals((Array.isArray(data.goals) ? data.goals : []).map((g) => {
        const fixed = normalizeReadings(g.readings || []);
        return fixed === g.readings ? g : { ...g, readings: fixed };
      }));
      setActiveGoalId(data.activeGoalId || null);
      setRandomReadings(normalizeReadings(Array.isArray(data.randomReadings) ? data.randomReadings : []));
      const s = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
      if (!data.settings?.theme && data.settings?.darkMode) s.theme = "dark";
      setSettings(s);
      setLoadState("ready");
    } catch {
      // Never fall through to an empty state here: saving it would overwrite the real data.
      setLoadState("error");
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (user) { load(user.uid); return; }
    setGoals([]); setActiveGoalId(null); setRandomReadings([]); setSettings(DEFAULT_SETTINGS); setLoadState("idle"); setSaveState("idle");
  }, [authReady, user, load]);

  // ── save (debounced, flushed when the app is hidden or closed) ──
  const flush = useCallback(() => {
    if (!pending.current) return;
    const { uid, payload } = pending.current;
    pending.current = null;
    clearTimeout(saveTimer.current);
    setSaveState("saving");
    setDoc(appDocRef(uid), { ...payload, updatedAt: serverTimestamp() }, { merge: true })
      .then(() => setSaveState("saved"))
      .catch(() => setSaveState("error"));
  }, []);

  useEffect(() => {
    if (loadState !== "ready" || !user) return;
    pending.current = { uid: user.uid, payload: { goals, activeGoalId, randomReadings, settings } };
    setSaveState("saving");
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(flush, 600);
  }, [goals, activeGoalId, randomReadings, settings, loadState, user, flush]);

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => { document.removeEventListener("visibilitychange", onHide); window.removeEventListener("pagehide", flush); };
  }, [flush]);

  // ── favorite verse / reflection ──
  const closeAsk = useCallback(() => { clearTimeout(askTimer.current); askDirty.current = false; setAsk(null); }, []);
  // One card at a time, for the latest chapter. A half-made choice is never swapped out.
  const queueAsk = (ch) => {
    if (!shouldAsk(ch, { enabled: settings.versePrompt !== false, entry: journal.entries[ch], busy: askDirty.current })) return;
    closeAsk();
    askTimer.current = setTimeout(() => setAsk(ch), ASK_DELAY);
  };
  const dropAsk = (ch) => {
    clearTimeout(askTimer.current);
    setAsk((a) => { if (a === ch) askDirty.current = false; return a === ch ? null : a; });
  };
  useEffect(() => { closeAsk(); setReflect(null); }, [user?.uid, closeAsk]);
  const journalFailed = (e) => showToast(e?.unshareFailed ? "Couldn't remove it from friends' feed. Try again."
    : e?.shareFailed ? "Saved for you, but it couldn't be shared." : "That couldn't be saved. Check your connection.");
  const share = {
    state: settings.shareReading === false ? "setting" : social.notesOn ? "ok" : "unavailable",
    remembered: settings.shareNotes !== false,
  };
  // Saves, remembers the share choice if the switch was touched, and says who can see it.
  const keep = (chapter, changes, choice, done) => {
    journal.save(chapter, changes).catch(journalFailed);
    if (choice != null) setSettings((s) => ({ ...s, shareNotes: choice }));
    const shared = changes.share ?? journal.entries[chapter]?.share;
    showToast(`${done}${shared && share.state === "ok" ? " · friends can see it" : " · only you can see it"}`);
  };

  // ── derived ──
  const activeGoal = goals.find((g) => g.id === activeGoalId) || null;
  const streak = useMemo(() => {
    const days = new Set();
    goals.forEach((g) => (g.readings || []).forEach((r) => !r.backfilled && r.date && days.add(r.date)));
    randomReadings.forEach((r) => r.date && days.add(r.date));
    return streaksFromDates(days);
  }, [goals, randomReadings]);
  const readToday = useMemo(() => readTodayCount(goals, randomReadings), [goals, randomReadings]);

  // ── actions ──
  const noteReadToday = () => {
    const t = todayStr();
    if (user && markedDay.current !== t) { markedDay.current = t; markReadToday(user.uid); }
  };

  const complete = (ch, origin) => {
    if (!activeGoal || (activeGoal.readings || []).some((r) => r.chapter === ch)) return;
    const ts = Date.now();
    const entry = { chapter: ch, date: todayStr(), ts };
    setGoals((p) => p.map((g) => {
      const applies = g.id === activeGoalId || (settings.crossGoalSharing && g.chapters.includes(ch));
      if (!applies || (g.readings || []).some((r) => r.chapter === ch)) return g;
      return { ...g, readings: [...(g.readings || []), entry] };
    }));
    setConfetti(origin); setTimeout(() => setConfetti(null), 1700);
    if (settings.audio) playChoir();
    navigator.vibrate?.(12);
    noteReadToday();
    social.publish(ch, entry.date);
    queueAsk(ch);
    if (social.status === "on" && social.sharing) setPrompt(ch);

    const bk = getBook(ch);
    const done = new Set([...(activeGoal.readings || []).map((r) => r.chapter), ch]);
    const bookChs = activeGoal.chapters.filter((c) => getBook(c) === bk);
    const finishedBook = bookChs.length > 1 && bookChs.every((c) => done.has(c));
    const finishedPlan = activeGoal.chapters.every((c) => done.has(c));
    if (finishedBook || finishedPlan) setTimeout(() => setCelebrate({ book: bk, plan: finishedPlan ? activeGoal.name : null, chapters: bookChs.length }), 700);
    showToast(`${ch} marked as read`, { label: "Undo", run: () => uncomplete(ch, ts) });
  };

  const uncomplete = (ch, ts) => {
    // Take it back from friends too, unless the same day still has it from somewhere else.
    const hit = (r, g) => (ts != null ? r.ts === ts : g.id === activeGoalId) && r.chapter === ch;
    const { goals: all, randomReadings: extra } = readingsRef.current;
    const dates = new Set(all.flatMap((g) => (g.readings || []).filter((r) => hit(r, g) && !r.backfilled && r.date).map((r) => r.date)));
    if (ts != null) dates.add(todayStr());
    const kept = [...extra, ...all.flatMap((g) => (g.readings || []).filter((r) => !hit(r, g) && !r.backfilled))];
    dates.forEach((date) => { if (!kept.some((r) => r.chapter === ch && r.date === date)) social.unpublish(ch, date); });
    setPrompt((p) => (p === ch ? null : p));
    dropAsk(ch); // anything already saved in the journal is kept
    setGoals((p) => p.map((g) => {
      if (ts == null && g.id !== activeGoalId) return g;
      const readings = (g.readings || []).filter((r) => !(r.chapter === ch && (ts == null || r.ts === ts)));
      return readings.length === (g.readings || []).length ? g : { ...g, readings };
    }));
  };

  const askUncomplete = (ch) => {
    const prev = activeGoal?.readings?.find((r) => r.chapter === ch);
    const shared = social.byPerson[user.uid]?.some((d) => d.date === prev?.date && d.chapters?.includes(ch));
    uncomplete(ch);
    if (prev) showToast(`${ch} marked unread`, { label: "Undo", run: () => { if (shared) social.publish(ch, prev.date); setGoals((p) => p.map((g) => (g.id === activeGoalId ? { ...g, readings: [...(g.readings || []), prev] } : g))); } });
  };

  const logRandom = (ch) => {
    setRandomReadings((p) => [...p, { chapter: ch, date: todayStr(), ts: Date.now() }]);
    noteReadToday();
    social.publish(ch, todayStr());
    queueAsk(ch);
    if (social.status === "on" && social.sharing) setPrompt(ch);
    showToast(`Logged ${ch}`);
  };

  const createPlan = (g) => { setGoals((p) => [...p, g]); setActiveGoalId(g.id); setSheet(null); setPage("main"); };
  const updateGoal = (id, patch) => setGoals((p) => p.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  const deleteGoal = (id) => {
    const idx = goals.findIndex((g) => g.id === id);
    const removed = goals[idx];
    const wasActive = activeGoalId === id;
    setGoals((p) => p.filter((g) => g.id !== id));
    if (wasActive) setActiveGoalId(goals.find((g) => g.id !== id && !isGoalComplete(g))?.id || null);
    showToast(`Deleted “${removed.name}”`, { label: "Undo", run: () => { setGoals((p) => { const n = [...p]; n.splice(idx, 0, removed); return n; }); if (wasActive) setActiveGoalId(id); } }, 7000);
  };

  const switchPage = (p) => { setPage(p); contentRef.current?.scrollTo({ top: 0 }); };

  // ── screens ──
  if (!authReady || (user && (loadState === "loading" || loadState === "idle"))) return <Splash mode={mode} text={authReady ? "Opening your reading…" : "Signing you in…"} />;
  if (!user) return <SignIn mode={mode} error={authError} onSignIn={() => signIn().catch((e) => setAuthError(e?.message || "Sign-in failed"))} />;
  if (loadState === "error") return (
    <Splash mode={mode} text="Couldn't reach your reading data. Your history is safe; nothing was changed.">
      <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => load(user.uid)}>Try again</button>
    </Splash>
  );

  const todays = social.myToday?.chapters || [];
  const write = (chapter) => { clearToast(); setWriting(chapter); };
  const goRead = () => switchPage("main");
  const finishInvite = () => { clearInvite(); setInvite(""); };

  const donePct = activeGoal?.chapters.length ? new Set((activeGoal.readings || []).map((r) => r.chapter)).size / activeGoal.chapters.length : 0;

  return (
    <ArtProvider mode={mode}>
      <div className="shell">
        <Backdrop mode={mode} />
        <header className="topbar">
          <div className="topbar-row">
            <div className="brand">
              <span className="brand-mark"><Icon type="leaf" size={16} /></span>
              <h1 className="display">Scripture</h1>
              <span className={`save-dot ${saveState}`} title={saveState === "error" ? "Couldn't save. Will retry on your next change." : "Synced"}>
                <i />{saveState === "saving" ? "Saving" : saveState === "error" ? "Not saved" : ""}
              </span>
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button className="icon-btn" onClick={() => setSheet("log")} aria-label="Log a reading" title="Log a reading outside your plans"><Icon type="bookmark" size={16} /></button>
              <button className="btn btn-primary btn-sm" onClick={() => setSheet("newPlan")}><Icon type="plus" size={14} />Plan</button>
            </div>
          </div>
          {page === "main" && goals.length > 0 && (
            <button className="plan-picker" onClick={() => setSheet("plans")}>
              <Icon type="target" size={16} color="var(--leaf)" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <b style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{activeGoal?.name || "Choose a plan"}</b>
                  {activeGoal && <span className="tiny faint num">{Math.round(donePct * 100)}%</span>}
                </div>
                {activeGoal && <div className="bar"><i style={{ width: `${donePct * 100}%` }} /></div>}
              </div>
              <Icon type="chevron-down" size={14} color="var(--ink-3)" />
            </button>
          )}
        </header>

        <main className="content" ref={contentRef}>
          {page === "main" && <Reading goal={activeGoal} settings={settings} streak={streak} readToday={readToday} onComplete={complete} onUncomplete={askUncomplete} onNewPlan={() => setSheet("newPlan")}
            entries={journal.entries} onReflect={(chapter) => setReflect({ chapter })}
            banner={<NudgeBanner social={social} />}
            prompt={prompt && !ask && <ThoughtPrompt chapter={prompt} onWrite={() => write(prompt)} onDismiss={() => setPrompt(null)} />} />}
          {page === "friends" && <Friends social={social} onRead={goRead} onInviteCode={setInvite} toast={showToast} />}
          {page === "feed" && <Feed social={social} onWrite={write} onReflect={(chapter) => setReflect({ chapter })} onFriends={() => switchPage("friends")} toast={showToast} />}
          {page === "analytics" && <div className="insight-switch"><div className="seg">
            {[["stats", "Your stats"], ["discoveries", "Discoveries"], ["journal", "Journal"]].map(([k, l]) => <button key={k} className={insight === k ? "on" : ""} onClick={() => setInsight(k)}>{l}</button>)}
          </div></div>}
          {page === "analytics" && insight === "stats" && <Analytics goals={goals} randomReadings={randomReadings} activeGoalId={activeGoalId} onOpenWrapped={() => setSheet("wrapped")} />}
          {page === "analytics" && insight === "discoveries" && <Discoveries goals={goals} randomReadings={randomReadings} />}
          {page === "analytics" && insight === "journal" && <Journal entries={journal.entries} onOpen={(chapter) => setReflect({ chapter })}
            finished={[...goals.flatMap((g) => g.readings || []), ...randomReadings].map((r) => r.chapter)} />}
          {page === "settings" && <Settings user={user} settings={settings} onSettings={setSettings} goals={goals} onUpdateGoal={updateGoal} onDeleteGoal={deleteGoal}
            onOpenWrapped={() => setSheet("wrapped")} toast={showToast} onSignOut={() => { flush(); signOut(auth).catch(() => undefined); }} />}
        </main>

        <nav className="tabbar">
          <div className="tabbar-inner">
            {[["friends", "users", "Friends"], ["feed", "message", "Feed"], ["main", "book", "Reading"], ["analytics", "chart", "Analytics"], ["settings", "settings", "Settings"]].map(([id, icon, label]) => (
              <button key={id} className={`tab ${page === id ? "active" : ""}`} onClick={() => switchPage(id)} aria-current={page === id ? "page" : undefined}>
                <Icon type={icon} size={21} /><span>{label}</span>
                {id === "friends" && social.badge > 0 && <em className="badge num" aria-label={`${social.badge} new`}>{social.badge}</em>}
              </button>
            ))}
          </div>
        </nav>

        {sheet === "newPlan" && <NewPlan onClose={() => setSheet(null)} onCreate={createPlan} />}
        {sheet === "log" && <LogReading onClose={() => setSheet(null)} onLog={logRandom} />}
        {sheet === "wrapped" && <BibleWrapped goals={goals} randomReadings={randomReadings} onClose={() => setSheet(null)} />}
        {sheet === "plans" && <PlanList goals={goals} activeGoalId={activeGoalId} onPick={(id) => { setActiveGoalId(id); setSheet(null); }} onNew={() => setSheet("newPlan")} onClose={() => setSheet(null)} />}
        {writing && <ThoughtSheet initial={writing} chapters={todays.includes(writing) ? todays : [...todays, writing]} notes={social.myToday?.notes}
          onClose={() => setWriting(null)}
          onSave={(note) => { setPrompt(null); social.addNote(note).catch(() => showToast("Your thought couldn't be shared. Try again in a moment.")); showToast("Shared with your friends"); }} />}
        {ask && <VerseDock key={ask} chapter={ask} entry={journal.entries[ask]} share={share} hidden={!!(sheet || writing || reflect || celebrate || invite)}
          onDirty={(d) => { askDirty.current = d; }} onClose={closeAsk}
          onKeep={(changes, choice) => { keep(ask, changes, choice, `Kept ${ask}:${changes.verse}`); closeAsk(); }}
          onWrite={(verse, choice) => { clearToast(); setReflect({ chapter: ask, verse, share: choice }); closeAsk(); }} />}
        {reflect && <ReflectSheet key={reflect.chapter} uid={user.uid} chapter={reflect.chapter} startVerse={reflect.verse} startShare={reflect.share} share={share} entry={journal.entries[reflect.chapter]}
          onClose={() => setReflect(null)}
          onSave={(changes, choice) => keep(reflect.chapter, changes, choice, "Saved")}
          onDelete={() => { journal.remove(reflect.chapter).catch(journalFailed); showToast("Deleted from your journal"); }} />}
        {invite && social.status === "on" && <InviteSheet social={social} code={invite} onDone={finishInvite} toast={showToast} />}
        {celebrate && <Celebration {...celebrate} onClose={() => setCelebrate(null)} />}
        <Confetti origin={confetti} />
        <Toast toast={toast} onDone={clearToast} />
      </div>
    </ArtProvider>
  );
}

function Backdrop({ mode }) {
  const src = useMemo(() => (mode === "dark" ? botanicalArt({ mode, w: 900, h: 1400, seed: "Scripture garden" }) : artUrl("backdrop")), [mode]);
  return <div className="backdrop" style={{ backgroundImage: `url("${src}")` }} aria-hidden />;
}

function PlanList({ goals, activeGoalId, onPick, onNew, onClose }) {
  const active = goals.filter((g) => !isGoalComplete(g));
  const done = goals.filter(isGoalComplete);
  const Row = (g) => {
    const n = new Set((g.readings || []).map((r) => r.chapter)).size;
    const next = g.chapters.find((c) => !(g.readings || []).some((r) => r.chapter === c));
    return (
      <button key={g.id} className={`option ${g.id === activeGoalId ? "on" : ""}`} style={{ padding: 0, overflow: "hidden" }} onClick={() => onPick(g.id)}>
        <div style={{ width: 64, alignSelf: "stretch", flexShrink: 0 }}><BookArt book={getBook(next || g.chapters[g.chapters.length - 1] || "Genesis 1")} shape="square" /></div>
        <div style={{ flex: 1, padding: "10px 4px", minWidth: 0 }}>
          <b style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{g.name}</b>
          <span className="tiny faint">{n}/{g.chapters.length} · {next ? `next: ${next}` : "complete"}</span>
          <div className="bar" style={{ height: 4, marginTop: 6 }}><i style={{ width: `${(n / Math.max(1, g.chapters.length)) * 100}%` }} /></div>
        </div>
        <span style={{ width: 34, display: "grid", placeItems: "center" }}>{g.id === activeGoalId && <Icon type="check-circle" size={18} color="var(--leaf)" />}</span>
      </button>
    );
  };
  return (
    <Sheet title="Your plans" onClose={onClose} footer={<button className="btn btn-primary" onClick={onNew}><Icon type="plus" size={15} />New plan</button>}>
      {active.map(Row)}
      {done.length > 0 && <><p className="eyebrow" style={{ margin: "16px 0 8px" }}>Completed</p>{done.map(Row)}</>}
    </Sheet>
  );
}

function Celebration({ book, plan, chapters, onClose }) {
  return (
    <div className="celebrate" onClick={onClose}>
      <div className="celebrate-card" onClick={(e) => e.stopPropagation()}>
        <div className="art"><BookArt book={book} /></div>
        <div className="body">
          <p className="eyebrow">{plan ? "Plan complete" : "Book complete"}</p>
          <h2 style={{ marginTop: 6 }}>{plan ? plan : `You finished ${book}`}</h2>
          <p className="muted" style={{ marginTop: 8, fontStyle: "italic" }}>{plan ? `Every chapter, start to finish. Well done.` : `${chapters} chapters. “${bookTheme(book).epithet}.”`}</p>
          <button className="btn btn-primary" style={{ marginTop: 18, width: "100%" }} onClick={onClose}>Keep going</button>
        </div>
      </div>
    </div>
  );
}

function Splash({ mode, text, children }) {
  const src = useMemo(() => botanicalArt({ mode, w: 900, h: 1400, seed: "Scripture garden" }), [mode]);
  return (
    <div className="center-screen">
      <div className="backdrop" style={{ backgroundImage: `url("${src}")` }} />
      <div style={{ position: "relative", textAlign: "center", maxWidth: 320 }}>
        <span className="loader-leaf" style={{ display: "inline-block" }}><Icon type="leaf" size={34} /></span>
        <p className="display" style={{ fontSize: 22, marginTop: 10, color: "var(--ink-2)" }}>{text}</p>
        {children}
      </div>
    </div>
  );
}

function SignIn({ mode, error, onSignIn }) {
  const bg = useMemo(() => botanicalArt({ mode, w: 900, h: 1400, seed: "Scripture garden" }), [mode]);
  return (
    <div className="center-screen">
      <div className="backdrop" style={{ backgroundImage: `url("${bg}")` }} />
      <div className="signin card">
        <div className="art"><img className="book-art" src={artUrl("signin")} alt="" /></div>
        <div className="body">
          <h1>Scripture</h1>
          <p className="muted" style={{ marginTop: 8, lineHeight: 1.5 }}>Walk through the Bible one chapter at a time.</p>
          <ul>
            <li><Icon type="target" size={16} color="var(--leaf)" />Pick a plan and always know what to read next.</li>
            <li><Icon type="flame" size={16} color="var(--leaf)" />Build a streak and watch your progress grow.</li>
            <li><Icon type="leaf" size={16} color="var(--leaf)" />A painting for every book, synced across your devices.</li>
          </ul>
          <button className="btn btn-primary" style={{ marginTop: 18, width: "100%", padding: 13 }} onClick={onSignIn}>Sign in with Google</button>
          <InstallButton className="btn btn-quiet btn-sm" style={{ marginTop: 8, width: "100%" }} />
          {error && <p className="tiny" style={{ color: "var(--berry)", marginTop: 10 }}>{error}</p>}
        </div>
      </div>
    </div>
  );
}
