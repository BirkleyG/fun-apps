import { BIBLE_BOOKS, getBook } from "../data/books";
import { buildChronPlan } from "../data/chronPlan";
import { localDateStr } from "./dates";

export const PLAN_TYPES = [
  { id: "canonical", label: "Canonical", desc: "All 66 books in biblical order" },
  { id: "chronological", label: "Chronological", desc: "Interleaved historically, as events occurred" },
  { id: "nt", label: "New Testament", desc: "Matthew through Revelation" },
  { id: "ot", label: "Old Testament", desc: "Genesis through Malachi" },
  { id: "gospels", label: "Gospels", desc: "Matthew, Mark, Luke & John" },
  { id: "custom", label: "Custom", desc: "Choose your own books and order" },
];

export function getBooksForType(type) {
  if (type === "canonical") return BIBLE_BOOKS.map((b) => b.name);
  if (type === "nt") return BIBLE_BOOKS.filter((b) => b.testament === "NT").map((b) => b.name);
  if (type === "ot") return BIBLE_BOOKS.filter((b) => b.testament === "OT").map((b) => b.name);
  if (type === "gospels") return ["Matthew", "Mark", "Luke", "John"];
  return [];
}

export function buildChapters(bookNames) {
  const out = [];
  bookNames.forEach((n) => {
    const b = BIBLE_BOOKS.find((x) => x.name === n);
    if (b) for (let i = 1; i <= b.chapters; i++) out.push(`${n} ${i}`);
  });
  return out;
}

export function getChapterList(type, customBooks = []) {
  if (type === "chronological") return buildChronPlan();
  if (type === "custom") return buildChapters(customBooks.filter((b) => b.selected).map((b) => b.name));
  return buildChapters(getBooksForType(type));
}

// A reading counts toward analytics (streaks, busiest day, heatmap…) only if it was actually
// logged. Chapters auto-completed via "Start In Progress" are real completions, not reading events.
export const isTrackedReading = (r) => !r?.backfilled;

// Existing accounts may already have the "instant 500-chapter day" bug baked into their data:
// a burst of readings on one day with timestamps exactly 500ms apart. Flag those as backfilled.
export function flagLegacyBackfill(readings) {
  if (!Array.isArray(readings) || readings.length === 0) return readings;
  const byDate = {};
  readings.forEach((r, idx) => { if (r.date) (byDate[r.date] ||= []).push(idx); });
  const flagged = new Set();
  Object.values(byDate).forEach((idxs) => {
    if (idxs.length < 8) return;
    const entries = idxs.map((i) => ({ i, ts: readings[i].ts })).filter((e) => typeof e.ts === "number").sort((a, b) => a.ts - b.ts);
    if (entries.length < 8) return;
    let stepMatches = 0;
    for (let k = 1; k < entries.length; k++) if (entries[k].ts - entries[k - 1].ts === 500) stepMatches++;
    if (stepMatches >= entries.length - 2) idxs.forEach((i) => flagged.add(i));
  });
  if (flagged.size === 0) return readings;
  return readings.map((r, idx) => (flagged.has(idx) && !r.backfilled ? { ...r, backfilled: true } : r));
}

// Re-derive each logged reading's calendar day from its exact timestamp, in local time.
// Repairs dates written by older versions that used UTC.
export function relocalizeDates(readings) {
  if (!Array.isArray(readings)) return readings;
  let changed = false;
  const out = readings.map((r) => {
    if (r.backfilled || typeof r.ts !== "number") return r;
    const d = localDateStr(new Date(r.ts));
    if (d === r.date) return r;
    changed = true;
    return { ...r, date: d };
  });
  return changed ? out : readings;
}

export function normalizeReadings(readings) {
  return relocalizeDates(flagLegacyBackfill(readings));
}

export const doneSetOf = (goal) => new Set((goal?.readings || []).map((r) => r.chapter));
export const isGoalComplete = (g) => g.chapters.length > 0 && doneSetOf(g).size >= g.chapters.length;

export function nextChapterOf(goal) {
  if (!goal) return null;
  const done = doneSetOf(goal);
  return goal.chapters.find((c) => !done.has(c)) || null;
}

/** Position of a chapter within its book's run inside the plan. */
export function bookProgressInPlan(goal, chapter) {
  const bk = getBook(chapter);
  const done = doneSetOf(goal);
  const chs = goal.chapters.filter((c) => getBook(c) === bk);
  return { book: bk, total: chs.length, done: chs.filter((c) => done.has(c)).length };
}
