import { DAY, addDays, dayKey, dayOf, daysBetween, today } from "./dates";

const EMPTY = { sessions: [], current: 0, total: 0, percent: 0, status: "want", startedAt: "", lastAt: "", finishedAt: "", days: null };

// One pass over the library: where each book stands and what each session added.
export function buildIndex(books, sessions, pagesPerMinute) {
  const byBook = new Map();
  for (const s of sessions) {
    if (!byBook.has(s.bookId)) byBook.set(s.bookId, []);
    byBook.get(s.bookId).push(s);
  }
  const meta = new Map();
  const delta = new Map();
  const pages = new Map();
  const bookById = new Map(books.map((b) => [b.id, b]));

  for (const book of books) {
    const list = (byBook.get(book.id) || []).slice().sort((a, b) => new Date(a.date) - new Date(b.date));
    const audio = book.format === "audible";
    const total = (book.format === "paged" ? book.totalPages : book.totalMinutes) || 0;
    let current = 0;
    let finishedAt = "";
    for (const s of list) {
      const end = s.endValue || 0;
      const add = Math.max(0, end - current);
      // A correction is the one kind of entry that can move the bookmark back.
      current = s.isCorrection ? end : Math.max(current, end);
      delta.set(s, add);
      pages.set(s, audio ? Math.round(add * pagesPerMinute) : add);
      if (total > 0 && current >= total) finishedAt = finishedAt || dayOf(s.date);
      else finishedAt = "";
    }
    const startedAt = list.length ? dayOf(list[0].date) : "";
    meta.set(book.id, {
      sessions: list,
      current,
      total,
      percent: total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0,
      status: !list.length ? "want" : finishedAt ? "finished" : "reading",
      startedAt,
      lastAt: list.length ? list[list.length - 1].date : "",
      finishedAt,
      days: finishedAt ? Math.max(1, daysBetween(startedAt, finishedAt) + 1) : null,
    });
  }

  const perDay = {};
  for (const s of sessions) {
    const p = pages.get(s) || 0;
    const d = dayOf(s.date);
    if (d) perDay[d] = (perDay[d] || 0) + p;
  }

  return {
    books,
    sessions,
    perDay,
    readDays: new Set(sessions.map((s) => dayOf(s.date)).filter(Boolean)),
    book: (id) => bookById.get(id),
    meta: (book) => meta.get(book?.id) || EMPTY,
    delta: (s) => delta.get(s) || 0,
    pages: (s) => pages.get(s) || 0,
    withStatus: (status) => books.filter((b) => meta.get(b.id).status === status),
  };
}

export function projection(book, ix, windowDays) {
  const { sessions, current, total } = ix.meta(book);
  const recent = sessions.filter((s) => Date.now() - new Date(s.date).getTime() < windowDays * DAY);
  if (recent.length < 2 || current >= total) return null;
  const first = recent[0];
  const last = recent[recent.length - 1];
  const rate = ((last.endValue || 0) - (first.endValue || 0)) / Math.max(1, (new Date(last.date) - new Date(first.date)) / DAY);
  if (rate <= 0) return null;
  const daysLeft = (total - current) / rate;
  if (daysLeft > 3650) return null;
  return { finish: dayKey(new Date(Date.now() + daysLeft * DAY)), perDay: Math.max(1, Math.round(rate)) };
}

// A streak survives until the end of today, so not having read yet doesn't zero it.
export function currentStreak(readDays) {
  let d = today();
  if (!readDays.has(d)) d = addDays(d, -1);
  let n = 0;
  while (readDays.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function sumDays(perDay, from, to) {
  let n = 0;
  for (const [d, v] of Object.entries(perDay)) if (d >= from && d <= to) n += v;
  return n;
}
