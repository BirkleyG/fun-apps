import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../firebase";

export const genId = () => Math.random().toString(36).slice(2, 10);

// name, colour, and the colour older versions saved by default. Libraries that never
// changed a genre's colour move to the new one; hand-picked colours are left alone.
const GENRES = [
  ["Fantasy", "#5a3ea6", "#5e3a8a"],
  ["Science Fiction", "#0f62d6", "#1a5f80"],
  ["Horror", "#a8112a", "#7a1a2a"],
  ["Mystery", "#1e2b57", "#2d3454"],
  ["Romance", "#dd3f73", "#8a3560"],
  ["Historical", "#9a5a1c", "#6b4e1a"],
  ["Thriller", "#202024", "#3a2010"],
  ["Literary", "#0b7770", "#2a4a4a"],
  ["Non-fiction", "#f0b41c", "#1e4a2a"],
  ["Biography", "#d4532a", "#4a3520"],
  ["Self-Help", "#2f8f57", "#2a5040"],
  ["Young Adult", "#8a55d6", "#3a2a6a"],
  ["Children's", "#f2793a", "#7a3a10"],
  ["Poetry", "#7a2b61", "#5a2a5a"],
  ["Graphic Novel", "#14a0c4", "#1a3a6a"],
];
export const DEFAULT_GENRES = GENRES.map(([name, color]) => ({ name, color }));
const OLD_COLOR = new Map(GENRES.map(([name, , old]) => [name, old]));
const NEW_COLOR = new Map(GENRES.map(([name, color]) => [name, color]));

export const DEFAULT_TAGS = ["favorite", "re-read", "borrowed", "gift", "audiobook-only", "DNF", "classics", "page-turner", "slow-burn", "recommended"];

export const STAT_LABELS = {
  showCoreMetrics: "Progress and the Librarian",
  showRateStats: "Pace and sessions",
  showProjections: "Forecast charts",
  showTimePatterns: "Streaks and weekdays",
  showBookBreakdown: "Books finished",
  showMotivation: "Best days",
};
export const DEFAULT_GOAL_STATS = Object.fromEntries(Object.keys(STAT_LABELS).map((k) => [k, true]));

export const defaultSettings = () => ({
  pagesPerMinute: 1.5,
  projectionWindow: 14,
  goalStats: DEFAULT_GOAL_STATS,
  genres: DEFAULT_GENRES,
  tags: DEFAULT_TAGS,
});

export const ART = [
  ["open-book", "Abstract"],
  ["stack", "Stacks"],
  ["bookmark", "Ribbons"],
  ["moon", "Moon"],
  ["spark", "Starburst"],
  ["map", "Contours"],
  ["castle", "Castle"],
  ["planet", "Planet"],
  ["leaf", "Leaves"],
  ["heart", "Heart"],
  ["key", "Key"],
  ["lamp", "Lamplight"],
  ["wave", "Waves"],
  ["crown", "Crown"],
  ["flask", "Flask"],
  ["compass", "Compass"],
];
const ART_IDS = new Set(ART.map(([id]) => id));
export const artId = (v) => (ART_IDS.has(v) ? v : "open-book");

export const tagList = (book) => (book?.tags ? String(book.tags).split(",").map((t) => t.trim()).filter(Boolean) : []);

function normalizeSettings(s) {
  if (!s || typeof s !== "object") return null;
  if (!Array.isArray(s.genres)) return s;
  return {
    ...s,
    genres: s.genres.map((g) =>
      OLD_COLOR.get(g.name) === String(g.color).toLowerCase() ? { ...g, color: NEW_COLOR.get(g.name) } : g
    ),
  };
}

export function normalizeAppData(data) {
  const source = data?.books || data?.sessions || data?.goals ? data : data?.state || data?.library || data?.data;
  if (!source || typeof source !== "object") return null;
  return {
    books: Array.isArray(source.books) ? source.books.map((b) => (b && typeof b === "object" ? { ...b, icon: artId(b.icon || b.emoji) } : b)) : [],
    sessions: Array.isArray(source.sessions) ? source.sessions : [],
    goals: Array.isArray(source.goals) ? source.goals : [],
    settings: normalizeSettings(source.settings),
  };
}

const APP_DOC_ID = "bobs-books";
const appDoc = (uid) => doc(db, "users", uid, "apps", APP_DOC_ID);
const legacyDocs = (uid) => [
  doc(db, "users", uid, "apps", "bobsBooks"),
  doc(db, "users", uid, "bobs-books", "data"),
  doc(db, "users", uid, "bobsBooks", "data"),
  doc(db, "bobs-books", uid),
  doc(db, "bobsBooks", uid),
];
const cacheKey = (uid) => `bobs-books-cache-${uid}`;

export function loadLocalCache(uid) {
  try {
    const raw = localStorage.getItem(cacheKey(uid));
    return raw ? normalizeAppData(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveLocalCache(uid, payload) {
  try {
    localStorage.setItem(cacheKey(uid), JSON.stringify({ ...payload, cachedAt: new Date().toISOString() }));
  } catch {
    /* storage full or blocked: the cloud copy still saves */
  }
}

export async function loadAppData(uid) {
  const main = await getDoc(appDoc(uid));
  const found = main.exists() && normalizeAppData(main.data());
  if (found) return found;
  for (const ref of legacyDocs(uid)) {
    // Old locations can be closed off by the security rules, which just means nothing is there.
    // Anything else (offline, say) must not pass for an empty library.
    const snap = await getDoc(ref).catch((e) => {
      if (e?.code === "permission-denied") return null;
      throw e;
    });
    const old = snap?.exists() && normalizeAppData(snap.data());
    if (old) return old;
  }
  return null;
}

export const saveAppData = (uid, payload) =>
  setDoc(appDoc(uid), { ...payload, updatedAt: serverTimestamp() }, { merge: true });
