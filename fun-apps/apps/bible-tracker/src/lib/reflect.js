// Pure logic for favorite verses and private reflections (no Firebase here, so tests can run it).
import { BOOK_BY_NAME, getBook, getChapterNum } from "../data/books.js";
import { verseCount } from "../data/verses.js";

export const TEXT_MAX = 4000;
export const PAGE_SIZE = 30;
export const DOC_PREFIX = "bible-tracker-journal-";

/** One small document per chapter, so nothing grows toward the 1 MB limit or overwrites a neighbor. */
export const docIdFor = (chapter) => `${DOC_PREFIX}${BOOK_BY_NAME[getBook(chapter)].index}-${getChapterNum(chapter)}`;

/** Verse ranges for the picker. Short chapters (up to 36) stay on one page. */
export function versePages(count) {
  if (count <= 0) return [];
  if (count <= 36) return [[1, count]];
  const pages = [];
  for (let a = 1; a <= count; a += PAGE_SIZE) pages.push([a, Math.min(count, a + PAGE_SIZE - 1)]);
  return pages;
}

export function cleanEntry(chapter, raw) {
  const verse = Number(raw?.verse);
  return {
    chapter,
    verse: Number.isInteger(verse) && verse >= 1 && verse <= verseCount(chapter) ? verse : null,
    text: typeof raw?.text === "string" ? raw.text.slice(0, TEXT_MAX) : "",
    share: raw?.share === true, // absent means private, so anything saved before sharing existed stays private
  };
}

/**
 * What to write for a change. Only the changed fields are sent, so a verse picked on one device
 * doesn't overwrite a reflection typed on another.
 */
export function planSave(chapter, saved, changes) {
  const next = cleanEntry(chapter, { ...saved, ...changes });
  if (!next.verse && !next.text.trim()) return saved ? { op: "delete" } : { op: "none" };
  const data = { chapter };
  if ("verse" in changes) data.verse = next.verse;
  if ("text" in changes) data.text = next.text;
  if ("share" in changes) data.share = next.share;
  return { op: "set", data };
}

/** What happens to the copy friends read (social/{uid}/shared) after a change to the private entry. */
export function planShare(chapter, saved, changes) {
  const next = cleanEntry(chapter, { ...saved, ...changes });
  if (next.share && (next.verse || next.text.trim())) return { op: "set", data: { chapter, verse: next.verse || 0, text: next.text.trim() } };
  return saved?.share ? { op: "delete" } : { op: "none" };
}
export const shareIdFor = (chapter) => docIdFor(chapter).slice(DOC_PREFIX.length);

/** A new note follows the remembered choice; a saved one keeps its own until the user changes it. */
export const shareChoice = (entry, remembered, canShare) => (entry ? entry.share : canShare && remembered !== false);

/** Should finishing this chapter open the favorite-verse card? */
export function shouldAsk(chapter, { enabled, entry, busy }) {
  return !!enabled && !busy && !entry?.verse && verseCount(chapter) > 0;
}

const QUESTIONS = [
  "What stayed with you?",
  "Is there anything here you're grateful for?",
  "What would you like to remember?",
  "Did anything surprise you?",
  "Is there a question you're left with?",
  "What might this change about your day?",
];
export const questionFor = (chapter) => QUESTIONS[[...chapter].reduce((a, c) => a + c.charCodeAt(0), 0) % QUESTIONS.length];

/** Bible order. */
export const byBibleOrder = (a, b) => BOOK_BY_NAME[getBook(a)].index - BOOK_BY_NAME[getBook(b)].index || getChapterNum(a) - getChapterNum(b);

// ── unsent drafts: kept on this device until saved or discarded ──
const draftKey = (uid, chapter) => `bt-draft:${uid}:${chapter}`;
export function readDraft(uid, chapter, store = globalThis.localStorage) {
  try { return JSON.parse(store.getItem(draftKey(uid, chapter))) || {}; } catch { return {}; }
}
export function writeDraft(uid, chapter, draft, store = globalThis.localStorage) {
  try {
    if (Object.keys(draft).length) store.setItem(draftKey(uid, chapter), JSON.stringify(draft));
    else store.removeItem(draftKey(uid, chapter));
  } catch { /* storage blocked or full */ }
}
