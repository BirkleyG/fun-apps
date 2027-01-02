// Pure friend/feed rules: no Firebase, no React. Tested with `npm test`.
const pad = (n) => String(n).padStart(2, "0");

export const NOTE_MAX = 500;
export const QUOTE_MAX = 300;
export const NOTES_PER_DAY = 6;
export const REACTIONS = [
  { id: "amen", icon: "leaf", label: "Amen" },
  { id: "love", icon: "heart", label: "Love this" },
  { id: "fire", icon: "flame", label: "Encouraged" },
];

/** "YYYY-MM-DD" right now for someone in `tz` (IANA). Falls back to their UTC offset in minutes. */
export function dateIn(tz, offsetMin = 0, now = new Date()) {
  if (tz) {
    try {
      const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" })
        .formatToParts(now).map((x) => [x.type, x.value]));
      return `${p.year}-${p.month}-${p.day}`;
    } catch { /* unknown zone: use the offset */ }
  }
  const d = new Date(now.getTime() + (offsetMin || 0) * 60000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export const dayOf = (person, now = new Date()) => dateIn(person?.tz, person?.offsetMin, now);

/** The person's day doc for their own "today", if they've read anything in it. */
export function readingToday(person, days, now = new Date()) {
  const today = dayOf(person, now);
  return (days || []).find((d) => d.date === today && d.chapters?.length) || null;
}

/** One nudge per friend per day, where "day" is the friend's local day (the rules enforce the same). */
export function nudgedToday(nudge, friend, now = new Date()) {
  if (!nudge) return false;
  const shift = (d) => dateIn(null, friend?.offsetMin, d);
  return shift(new Date(nudge.at ?? now)) === shift(now);
}

/** "John 1, John 2, John 3, Psalm 1" -> "John 1–3, Psalm 1" */
export function summarizeChapters(chapters = []) {
  const groups = [];
  for (const c of chapters) {
    const m = /^(.*) (\d+)$/.exec(c);
    if (!m) { groups.push({ book: c }); continue; }
    const book = m[1], n = Number(m[2]), last = groups[groups.length - 1];
    if (last && last.book === book && last.to === n - 1) last.to = n;
    else groups.push({ book, from: n, to: n });
  }
  return groups.map((g) => (g.from == null ? g.book : `${g.book} ${g.from}${g.to > g.from ? `–${g.to}` : ""}`)).join(", ");
}

/** Validates a typed thought. Returns null when there is nothing to share. */
export function cleanNote({ chapter, text, verse, quote }, at = Date.now()) {
  const t = String(text || "").trim().slice(0, NOTE_MAX);
  const q = String(quote || "").trim().slice(0, QUOTE_MAX);
  const n = Number(verse);
  const v = Number.isInteger(n) && n >= 1 && n <= 176 ? n : 0;
  if (!chapter || (!t && !v && !q)) return null;
  return { chapter: String(chapter).slice(0, 40), text: t, verse: v, quote: q, at };
}

/** Replace this chapter's note (or add one), keeping the newest few. */
export const withNote = (notes, note) => [...(notes || []).filter((n) => n.chapter !== note.chapter), note].slice(-NOTES_PER_DAY);

/** One card per person per day, plus one per shared note, newest first. Both arguments are { uid: [doc, …] }. */
export function buildFeed(byPerson, shared = {}) {
  const days = Object.entries(byPerson)
    .flatMap(([uid, list]) => (list || []).filter((d) => d.chapters?.length).map((d) => ({ ...d, uid })));
  const notes = Object.entries(shared)
    .flatMap(([uid, list]) => (list || []).map((n) => ({ ...n, uid, kind: "note" })));
  return [...days, ...notes].sort((a, b) => (b.at || 0) - (a.at || 0) || String(b.date || "").localeCompare(String(a.date || "")));
}

// No 0/O/1/I so a code can be read aloud.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function makeCode(random = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  return [...random(8)].map((b) => ALPHABET[b % ALPHABET.length]).join("");
}

/** Accepts a bare code ("abcd-2345") or a whole invite link. Returns "" if neither. */
export function parseCode(input) {
  let s = String(input || "").trim();
  const m = /[?&]invite=([^&#\s]+)/.exec(s);
  if (m) s = m[1];
  s = s.toUpperCase().replace(/[\s-]/g, "");
  return /^[A-HJ-NP-Z2-9]{8}$/.test(s) ? s : "";
}

export const inviteLink = (origin, base, code) => `${origin}${base}?invite=${code}`;
