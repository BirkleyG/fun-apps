import { lazy, Suspense, useEffect, useState } from "react";
import type { CSSProperties } from "react";

const getAppUrl = (envUrl: string | undefined, productionPath: string, devPort: number) => {
  if (envUrl && envUrl.trim().length > 0) return envUrl;
  return import.meta.env.DEV ? `http://localhost:${devPort}/` : productionPath;
};

const getBibleUrl = () => {
  const envUrl = import.meta.env.VITE_BIBLE_APP_URL as string | undefined;
  return getAppUrl(envUrl, "./bible-tracker/", 5174);
};

const getGradeEstimatorUrl = () => {
  const envUrl = import.meta.env.VITE_GRADE_ESTIMATOR_URL as string | undefined;
  return getAppUrl(envUrl, "./grade-estimator/", 5175);
};

const getCoinAtlasUrl = () => {
  const envUrl = import.meta.env.VITE_COIN_ATLAS_URL as string | undefined;
  return getAppUrl(envUrl, "./coin-atlas/", 5176);
};

const getBobsBooksUrl = () => {
  const envUrl = import.meta.env.VITE_BOBS_BOOKS_URL as string | undefined;
  return getAppUrl(envUrl, "./bobs-books/", 5177);
};

const getEmojiBattleUrl = () => {
  const envUrl = import.meta.env.VITE_EMOJI_BATTLE_URL as string | undefined;
  return getAppUrl(envUrl, "./emoji-battle/", 5178);
};

const getTimeLoopCyoaUrl = () => {
  const envUrl = import.meta.env.VITE_TIME_LOOP_CYOA_URL as string | undefined;
  return getAppUrl(envUrl, "./time-loop-cyoa/", 5179);
};

const getMuseumMasterpiecesUrl = () => {
  const envUrl = import.meta.env.VITE_MUSEUM_MASTERPIECES_URL as string | undefined;
  return getAppUrl(envUrl, "./museum-masterpieces/", 5180);
};

const getWorldOfFacesUrl = () => {
  const envUrl = import.meta.env.VITE_WORLD_OF_FACES_URL as string | undefined;
  return getAppUrl(envUrl, "./world-of-faces/", 5181);
};

const SCRIBE_LOCAL_URL = "http://localhost:8765/";

const downloadScribeInstaller = async () => {
  const base = new URL(import.meta.env.BASE_URL, window.location.origin).href;
  const res = await fetch(`${base}meeting-scribe-installer-template.txt`, { cache: "no-store" });
  if (!res.ok) throw new Error("Installer is not published yet. Merge to main so the site rebuilds.");
  const bat = (await res.text())
    .replace("__ZIP_URL__", `${base}meeting-scribe.zip`)
    .replace(/\r?\n/g, "\r\n");
  const url = URL.createObjectURL(new Blob([bat], { type: "application/octet-stream" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "Install-Meeting-Scribe.bat";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

function MeetingScribePanel() {
  const [note, setNote] = useState("");
  const install = async () => {
    setNote("");
    try {
      await downloadScribeInstaller();
      setNote("Downloaded. Open the file from your Downloads folder to install.");
    } catch (error) {
      setNote(error instanceof Error ? error.message : "Could not download the installer.");
    }
  };
  return (
    <section className="scribe" id="scribe" aria-labelledby="scribe-title">
      <div className="scribe__copy">
        <div className="scribe__kicker">Runs on your PC · free · offline</div>
        <h2 id="scribe-title">Meeting Scribe</h2>
        <p>
          Records your mic and computer audio, transcribes and translates live, saves the audio, then
          produces a very accurate transcript you can copy in one click. Your phone can record too and
          send straight to your computer.
        </p>
        <ol className="scribe__steps">
          <li>
            <b>Install</b> (once): download the installer and open it. It sets up everything, including
            Python if you don&apos;t have it. If Windows says &ldquo;protected your PC&rdquo;, choose{" "}
            <i>More info → Run anyway</i>.
          </li>
          <li>
            <b>Run</b>: use the Run button any time, or the <i>Meeting Scribe</i> desktop shortcut. Your
            browser opens the app. The first run needs a few minutes to download the speech models.
          </li>
        </ol>
      </div>
      <div className="scribe__actions">
        <button type="button" className="scribe__btn scribe__btn--primary" onClick={install}>
          Install on this PC
        </button>
        <a className="scribe__btn" href="meetingscribe://run">
          Run Meeting Scribe
        </a>
        <a className="scribe__btn scribe__btn--ghost" href={SCRIBE_LOCAL_URL}>
          Already running? Open it
        </a>
        <a className="scribe__link" href={`${import.meta.env.BASE_URL}meeting-scribe.zip`}>
          Download the files only (zip)
        </a>
        {note && <p className="scribe__note" role="status">{note}</p>}
      </div>
    </section>
  );
}

type AppTile = {
  title: string;
  subtitle: string;
  signal: string;
  meta: string;
  href: string;
  accent: string;
};

const AdminPage = lazy(() => import("./admin/AdminPage"));
const isAdminHash = () => window.location.hash.replace(/^#\/?/, "") === "admin";

export default function App() {
  const [admin, setAdmin] = useState(isAdminHash);
  useEffect(() => {
    const onHash = () => { setAdmin(isAdminHash()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  if (admin) {
    return (
      <Suspense fallback={<div className="page" style={{ padding: 40, color: "var(--muted)" }}>Loading admin…</div>}>
        <AdminPage />
      </Suspense>
    );
  }
  return <Launcher />;
}

function Launcher() {
  const apps: AppTile[] = [
    {
      title: "Bible Tracker",
      subtitle: "Reading plans, progress, cadence, and chapter-level momentum.",
      signal: "BT",
      meta: "Devotional focus",
      href: getBibleUrl(),
      accent: "#b46b48",
    },
    {
      title: "Grade Estimator",
      subtitle: "Scenario analysis for category weights, thresholds, and final outcomes.",
      signal: "GE",
      meta: "Academic cockpit",
      href: getGradeEstimatorUrl(),
      accent: "#47a3ff",
    },
    {
      title: "Coin Atlas",
      subtitle: "Scan world coins and banknotes, and paint in the globe they came from.",
      signal: "CA",
      meta: "Collector map",
      href: getCoinAtlasUrl(),
      accent: "#d1ad55",
    },
    {
      title: "Bob's Books",
      subtitle: "A quiet personal archive for books, sessions, and reading goals.",
      signal: "BB",
      meta: "Literary archive",
      href: getBobsBooksUrl(),
      accent: "#b98566",
    },
    {
      title: "Emoji Battle",
      subtitle: "Fast strategy battles with decks, lobbies, and sharp turn feedback.",
      signal: "EB",
      meta: "Arcade tactics",
      href: getEmojiBattleUrl(),
      accent: "#ffd23f",
    },
    {
      title: "Time Loop CYOA",
      subtitle: "A cinematic branching-story editor for timelines, nodes, and memory.",
      signal: "TL",
      meta: "Narrative engine",
      href: getTimeLoopCyoaUrl(),
      accent: "#a98cff",
    },
    {
      title: "Museum Masterpieces",
      subtitle: "Gallery-grade tracking for paintings, journeys, ratings, and notes.",
      signal: "MM",
      meta: "Art field guide",
      href: getMuseumMasterpiecesUrl(),
      accent: "#c9a84c",
    },
    {
      title: "World of Faces",
      subtitle: "A humane field recorder for interviews, consent, and saved voices.",
      signal: "WF",
      meta: "Documentary tool",
      href: getWorldOfFacesUrl(),
      accent: "#db4a3f",
    },
  ];

  return (
    <div className="page">
      <div className="grain" aria-hidden="true" />
      <header className="hero">
        <div className="hero__copy">
          <div className="hero__kicker">Fun Apps Studio</div>
          <h1>Small tools, treated like serious software.</h1>
          <p>
            A polished suite of focused utilities with expressive motion, tactile controls,
            and distinct product personalities.
          </p>
        </div>
        <div className="hero__panel" aria-hidden="true">
          <div className="orb orb--one" />
          <div className="orb orb--two" />
          <div className="hero__metric">
            <span>9</span>
            <small>apps in the suite</small>
          </div>
          <div className="hero__rail">
            {apps.slice(0, 5).map((app) => (
              <span key={app.title} style={{ "--accent": app.accent } as CSSProperties}>
                {app.signal}
              </span>
            ))}
          </div>
        </div>
      </header>

      <main className="library" aria-labelledby="library-title">
        <div className="library__header">
          <h2 id="library-title">App library</h2>
          <p>Each tile opens a dedicated app, keeping existing GitHub Pages routes intact.</p>
        </div>
        <div className="grid">
          {apps.map((app, index) => (
            <button
              key={app.title}
              className="tile"
              style={{ "--accent": app.accent, "--i": index } as CSSProperties}
              onClick={() => {
                window.location.href = app.href;
              }}
            >
              <span className="tile__shine" aria-hidden="true" />
              <span className="tile__top">
                <span className="tile__signal">{app.signal}</span>
                <span className="tile__meta">{app.meta}</span>
              </span>
              <span className="tile__title">{app.title}</span>
              <span className="tile__subtitle">{app.subtitle}</span>
              <span className="tile__action">Open app</span>
            </button>
          ))}
        </div>
        <MeetingScribePanel />
      </main>
      <footer className="site-foot">
        <a href="#admin">Admin</a>
      </footer>
    </div>
  );
}
