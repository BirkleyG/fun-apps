import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Books, GearSix, Plus, Target } from "@phosphor-icons/react";
import { getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from "firebase/auth";
import { auth, provider } from "./firebase";
import { DEFAULT_GENRES, defaultSettings, genId, loadAppData, loadLocalCache, saveAppData, saveLocalCache } from "./lib/data";
import { buildIndex } from "./lib/library";
import { sampleData } from "./lib/sample";
import { Btn, playFanfare, useToast } from "./components/ui";
import { BookForm, GoalForm, ReviewForm, SessionForm } from "./components/forms";
import BookSheet from "./components/BookSheet";
import Reading from "./pages/Reading";
import Library from "./pages/Library";
import Goals from "./pages/Goals";
import Settings from "./pages/Settings";
import SignIn from "./pages/SignIn";

const AUTH_ERRORS = {
  "auth/unauthorized-domain": "This web address isn't allowed to use Google sign-in yet. Add it in Firebase Authentication, then try again.",
  "auth/popup-blocked": "Your browser blocked the Google window. Trying the full-page sign-in instead.",
  "auth/popup-closed-by-user": "Google sign-in was closed before it finished.",
  "auth/cancelled-popup-request": "Google sign-in was closed before it finished.",
  "auth/network-request-failed": "Couldn't reach Google. Check your connection and try again.",
};
const authMessage = (e) => AUTH_ERRORS[e?.code] || "Google sign-in couldn't start. Please try again.";
const TRY_REDIRECT = new Set(["auth/popup-blocked", "auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/operation-not-supported-in-this-environment"]);

const TABS = [["reading", "Reading", BookOpen], ["library", "Library", Books], ["goals", "Goals", Target], ["settings", "Settings", GearSix]];
const tabFromHash = () => { const h = window.location.hash.slice(1); return TABS.some(([k]) => k === h) ? h : "reading"; };
const SAVE_TEXT = { saving: "Saving…", saved: "Saved", error: "Not saved to the cloud" };

export default function App() {
  const [sample, setSample] = useState(() => new URLSearchParams(window.location.search).has("sample"));
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  const [books, setBooks] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [goals, setGoals] = useState([]);
  const [settings, setSettings] = useState(defaultSettings);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saveState, setSaveState] = useState("idle");
  const saveTimer = useRef(null);
  const skipNextSave = useRef(false);

  const [tab, setTab] = useState(tabFromHash);
  const [shelf, setShelf] = useState("all");
  const [goalId, setGoalId] = useState(null);
  const [openId, setOpenId] = useState(null); // book sheet
  const [dialog, setDialog] = useState(null); // { type, ...props }, sits above the sheet
  const [toast, showToast] = useToast();

  useEffect(() => onAuthStateChanged(auth, (next) => { setUser(next); if (next) setAuthError(""); setAuthReady(true); }, () => setAuthReady(true)), []);
  useEffect(() => { getRedirectResult(auth).catch((e) => setAuthError(authMessage(e))); }, []);
  useEffect(() => {
    const onHash = () => { setTab(tabFromHash()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [goalId]);

  const go = useCallback((next, onShelf) => {
    if (onShelf) setShelf(onShelf);
    if (next === "goals") setGoalId(null);
    window.location.hash = next;
  }, []);

  const signIn = async () => {
    setAuthError("");
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, provider);
    } catch (e) {
      setAuthError(authMessage(e));
      if (TRY_REDIRECT.has(e?.code)) await signInWithRedirect(auth, provider).catch((e2) => setAuthError(authMessage(e2)));
    } finally {
      setAuthBusy(false);
    }
  };

  const fill = useCallback((data) => {
    setBooks(data?.books || []);
    setSessions(data?.sessions || []);
    setGoals(data?.goals || []);
    setSettings({ ...defaultSettings(), ...(data?.settings || {}) });
  }, []);

  // Whose library is open. Reload only when this changes, not whenever sign-in reports back.
  const owner = sample ? "sample" : authReady ? user?.uid || "nobody" : "checking";
  useEffect(() => {
    setOpenId(null);
    setDialog(null);
    setGoalId(null);
    setSaveState("idle");
    setLoadError(false);
    setLoaded(false);
    if (sample) { fill(sampleData()); setLoaded(true); return undefined; }
    if (!authReady) return undefined;
    if (!user) { fill(null); return undefined; }
    let cancelled = false;
    (async () => {
      let data;
      try {
        data = await loadAppData(user.uid);
        if (data) saveLocalCache(user.uid, data);
        else data = loadLocalCache(user.uid);
      } catch {
        data = loadLocalCache(user.uid);
        // Without either copy, stop here. Opening an empty library would let the next save erase the real one.
        if (!data) { if (!cancelled) setLoadError(true); return; }
      }
      if (cancelled) return;
      fill(data);
      skipNextSave.current = true;
      setLoaded(true);
    })();
    return () => { cancelled = true; };
  }, [owner, attempt, fill]);

  useEffect(() => {
    if (!loaded || !user || sample) return undefined;
    if (skipNextSave.current) { skipNextSave.current = false; return undefined; }
    const payload = { books, sessions, goals, settings };
    setSaveState("saving");
    saveLocalCache(user.uid, payload);
    saveTimer.current = setTimeout(() => {
      saveAppData(user.uid, payload).then(() => setSaveState("saved")).catch(() => setSaveState("error"));
    }, 450);
    return () => clearTimeout(saveTimer.current);
  }, [books, sessions, goals, settings, loaded, user, sample]);

  const ix = useMemo(() => buildIndex(books, sessions, settings.pagesPerMinute), [books, sessions, settings.pagesPerMinute]);
  const genres = settings.genres || DEFAULT_GENRES;
  const openBook = useCallback((b) => setOpenId(b.id), []);
  const close = () => setDialog(null);

  const updateBook = (id, patch) => setBooks((p) => p.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const saveBook = (b, isNew) => {
    if (isNew) { setBooks((p) => [...p, { ...b, createdAt: new Date().toISOString() }]); showToast(`Added ${b.title}`); } else updateBook(b.id, b);
    close();
  };
  const deleteBook = (book) => {
    const gone = sessions.filter((s) => s.bookId === book.id);
    setOpenId(null);
    setBooks((p) => p.filter((b) => b.id !== book.id));
    setSessions((p) => p.filter((s) => s.bookId !== book.id));
    showToast(`Deleted ${book.title}`, () => { setBooks((p) => [...p, book]); setSessions((p) => [...p, ...gone]); });
  };
  const logSession = (s) => {
    const next = [...sessions, { ...s, id: genId() }];
    const book = ix.book(s.bookId);
    const finished = ix.meta(book).status !== "finished" && buildIndex([book], next, settings.pagesPerMinute).meta(book).status === "finished";
    setSessions(next);
    if (finished) { setOpenId(null); setDialog({ type: "review", book, celebrate: true }); playFanfare(); } else { close(); showToast("Reading logged"); }
  };
  const deleteSession = (s) => {
    setSessions((p) => p.filter((x) => x !== s));
    showToast("Session deleted", () => setSessions((p) => [...p, s]));
  };
  const deleteGoal = (g) => {
    setGoalId(null);
    setGoals((p) => p.filter((x) => x.id !== g.id));
    showToast(`Deleted ${g.name}`, () => setGoals((p) => [...p, g]));
  };
  const saveGoal = (g) => {
    if (g.id) setGoals((p) => p.map((x) => (x.id === g.id ? g : x)));
    else { const id = genId(); setGoals((p) => [...p, { ...g, id }]); setGoalId(id); }
    close();
  };
  const log = (book) => (books.length ? setDialog({ type: "session", book }) : setDialog({ type: "book" }));
  const editSession = (s) => setDialog({ type: "session", initial: s });

  const leave = () => {
    if (!sample) return signOut(auth);
    window.history.replaceState(null, "", window.location.pathname);
    setTab("reading");
    return setSample(false);
  };

  if (!sample && authReady && !user) return <SignIn error={authError} busy={authBusy} onSignIn={signIn} onSample={() => setSample(true)} />;
  if (!loaded) {
    return (
      <main className="splash">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width="72" height="72" />
        {loadError ? (<>
          <h1>Couldn't open your library</h1>
          <p>Your books are safe. Check your connection and try again.</p>
          <Btn kind="solid" onClick={() => setAttempt((n) => n + 1)}>Try again</Btn>
        </>) : <p role="status">Opening your library…</p>}
      </main>
    );
  }

  const book = openId && ix.book(openId);
  return (
    <>
      <header className="top">
        <div className="wrap">
          <a href="#reading" className="brand"><img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width="32" height="32" />Bob's Books</a>
          <nav aria-label="Main">
            {TABS.map(([key, label, Icon]) => (
              <a key={key} href={`#${key}`} aria-current={tab === key ? "page" : undefined} onClick={() => key === "goals" && setGoalId(null)}>
                <Icon size={22} weight={tab === key ? "fill" : "regular"} aria-hidden="true" /><span>{label}</span>
              </a>
            ))}
          </nav>
          <span className={`save ${sample ? "idle" : saveState}`} role="status">{sample ? "Sample library" : SAVE_TEXT[saveState]}</span>
          <Btn kind="solid" icon={Plus} className="top-log" onClick={() => log(null)}>Log reading</Btn>
        </div>
      </header>
      <main className="main">
        {tab === "reading" && <Reading {...{ ix, settings, genres, go }} onLog={log} onQuickLog={logSession} onOpen={openBook} onAdd={() => setDialog({ type: "book" })} onEditSession={editSession} onDeleteSession={deleteSession} />}
        {tab === "library" && <Library {...{ ix, settings, genres, shelf, setShelf }} onOpen={openBook} onAdd={() => setDialog({ type: "book" })} />}
        {tab === "goals" && <Goals {...{ goals, ix, settings }} selected={goalId} setSelected={setGoalId} onAdd={() => setDialog({ type: "goal" })} onEdit={(g) => setDialog({ type: "goal", initial: g })} onDelete={deleteGoal} />}
        {tab === "settings" && <Settings {...{ ix, settings, setSettings, user, sample }} onSignOut={leave} />}
      </main>

      {book && (
        <BookSheet key={book.id} {...{ book, ix, settings, genres }} onClose={() => setOpenId(null)}
          onEdit={(b) => setDialog({ type: "book", initial: b })} onDelete={deleteBook} onLog={log}
          onEditSession={editSession} onDeleteSession={deleteSession} onReview={(b) => setDialog({ type: "review", book: b })}
          toast={toast} />
      )}
      {dialog?.type === "book" && <BookForm initial={dialog.initial} settings={settings} onSave={(b) => saveBook(b, !dialog.initial)} onClose={close} />}
      {dialog?.type === "session" && (
        <SessionForm ix={ix} genres={genres} book={dialog.book} initial={dialog.initial} onClose={close}
          onSave={(s) => { if (dialog.initial) { setSessions((p) => p.map((x) => (x === dialog.initial ? { ...x, ...s } : x))); close(); } else logSession(s); }} />
      )}
      {dialog?.type === "goal" && <GoalForm initial={dialog.initial} onSave={saveGoal} onClose={close} />}
      {dialog?.type === "review" && <ReviewForm key={dialog.book.id} book={ix.book(dialog.book.id) || dialog.book} ix={ix} genres={genres} celebrate={dialog.celebrate} onClose={close} onSave={(r) => { updateBook(dialog.book.id, r); close(); }} />}
      {/* Page content is inert behind the sheet, so there the toast has to live inside it. */}
      {!book && toast}
    </>
  );
}
