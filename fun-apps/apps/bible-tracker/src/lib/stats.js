// Analytics engine — every number on the Analytics page and in Bible Wrapped comes from here.
import { BIBLE_BOOKS, BOOK_CATS, TOTAL_CHAPTERS, getBook } from "../data/books";
import { addDays, daysBetween, localDateStr, parseDate, todayStr, weekStart } from "./dates";
import { isTrackedReading } from "./plans";

const inc = (obj, k, n = 1) => { obj[k] = (obj[k] || 0) + n; };
const topEntry = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1])[0] || null;

export const RANGES = [
  { id: "30", label: "30 days", days: 30 },
  { id: "90", label: "90 days", days: 90 },
  { id: "365", label: "1 year", days: 365 },
  { id: "all", label: "All time", days: null },
];

/** Current + longest streak from a set of "YYYY-MM-DD" days. A streak stays alive until a full day is missed. */
export function streaksFromDates(dateSet, today = todayStr()) {
  let current = 0;
  let cursor = dateSet.has(today) ? today : addDays(today, -1);
  while (dateSet.has(cursor)) { current++; cursor = addDays(cursor, -1); }
  let longest = 0;
  const sorted = [...dateSet].sort();
  let run = 0;
  for (let i = 0; i < sorted.length; i++) {
    run = i > 0 && daysBetween(sorted[i - 1], sorted[i]) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  return { current, longest: Math.max(longest, current), readToday: dateSet.has(today) };
}

export function computeStats({ goals, randomReadings, scope = "overall", range = "all" }) {
  const today = todayStr();
  const goal = scope === "overall" ? null : goals.find((g) => g.id === scope) || null;
  const sources = goal ? [goal] : goals;

  // Every chapter marked complete (backfill included — those were really read, just not on a known day).
  const completedSet = new Set();
  sources.forEach((g) => (g.readings || []).forEach((r) => completedSet.add(r.chapter)));
  if (!goal) randomReadings.forEach((r) => completedSet.add(r.chapter));

  // Genuine reading events with a real date.
  const allEvents = [];
  sources.forEach((g) => (g.readings || []).filter(isTrackedReading).forEach((r) => r.date && allEvents.push({ ...r, goalId: g.id })));
  if (!goal) randomReadings.filter(isTrackedReading).forEach((r) => r.date && allEvents.push({ ...r, goalId: "random" }));
  // With cross-plan sharing one sitting is stored in several plans; count it once.
  if (!goal) {
    const seenKey = new Set();
    for (let i = allEvents.length - 1; i >= 0; i--) {
      const k = `${allEvents[i].chapter}|${allEvents[i].date}`;
      if (seenKey.has(k)) allEvents.splice(i, 1); else seenKey.add(k);
    }
  }

  const rangeDef = RANGES.find((r) => r.id === range) || RANGES[3];
  const rangeStart = rangeDef.days ? addDays(today, -(rangeDef.days - 1)) : null;
  const events = rangeStart ? allEvents.filter((e) => e.date >= rangeStart) : allEvents;

  // All-time day map powers streaks and the heatmap; range day map powers the headline figures.
  const allDayCount = {};
  allEvents.forEach((e) => inc(allDayCount, e.date));
  const streak = streaksFromDates(new Set(Object.keys(allDayCount)), today);

  const dayCount = {}, monthCount = {}, weekCount = {}, chCount = {}, bookCount = {};
  const dow = [0, 0, 0, 0, 0, 0, 0];
  const hours = Array(24).fill(0);
  events.forEach((e) => {
    inc(dayCount, e.date);
    inc(monthCount, e.date.slice(0, 7));
    inc(weekCount, weekStart(e.date));
    inc(chCount, e.chapter);
    inc(bookCount, getBook(e.chapter));
    dow[parseDate(e.date).getDay()]++;
    if (typeof e.ts === "number") hours[new Date(e.ts).getHours()]++;
  });

  const activeDays = Object.keys(dayCount).length;
  const sortedDays = Object.keys(dayCount).sort();
  let longestGap = 0;
  for (let i = 1; i < sortedDays.length; i++) longestGap = Math.max(longestGap, daysBetween(sortedDays[i - 1], sortedDays[i]) - 1);

  // Weekly series (Monday-start) for the bar chart.
  const weeksShown = rangeDef.days ? Math.min(52, Math.max(5, Math.ceil(rangeDef.days / 7))) : 26;
  const thisWeek = weekStart(today);
  const weekly = [];
  for (let i = weeksShown - 1; i >= 0; i--) {
    const wk = addDays(thisWeek, -7 * i);
    weekly.push({ week: wk, count: weekCount[wk] || 0 });
  }
  // weekCount above is range-limited; for "all" make sure older weeks in view still count.
  if (!rangeDef.days) {
    const allWeek = {};
    allEvents.forEach((e) => inc(allWeek, weekStart(e.date)));
    weekly.forEach((w) => { w.count = allWeek[w.week] || 0; });
  }

  // Heatmap: always the last 53 weeks, ending this week.
  const heatStart = addDays(thisWeek, -52 * 7);
  const heatmap = [];
  for (let d = heatStart; d <= today; d = addDays(d, 1)) heatmap.push({ date: d, count: allDayCount[d] || 0 });

  // Coverage by book and by category.
  const bookCoverage = BIBLE_BOOKS.map((b) => {
    let read = 0;
    for (let i = 1; i <= b.chapters; i++) if (completedSet.has(`${b.name} ${i}`)) read++;
    return { ...b, read, pct: read / b.chapters };
  });
  const catOrder = ["pentateuch", "historical", "wisdom", "major-prophets", "minor-prophets", "gospels", "acts", "pauline", "general-epistles", "revelation"];
  const categoryCoverage = catOrder.map((c) => {
    const bs = bookCoverage.filter((b) => b.category === c);
    const total = bs.reduce((a, b) => a + b.chapters, 0);
    const read = bs.reduce((a, b) => a + b.read, 0);
    return { id: c, label: BOOK_CATS[c]?.label || c, read, total, pct: total ? read / total : 0 };
  });
  const testament = ["OT", "NT"].map((t) => {
    const bs = bookCoverage.filter((b) => b.testament === t);
    const total = bs.reduce((a, b) => a + b.chapters, 0);
    const read = bs.reduce((a, b) => a + b.read, 0);
    return { id: t, label: t === "OT" ? "Old Testament" : "New Testament", read, total, pct: total ? read / total : 0 };
  });
  const booksFinished = bookCoverage.filter((b) => b.read === b.chapters);

  // Stuck books: started, unfinished, untouched for a week.
  const weekAgo = addDays(today, -7);
  const stuckBooks = [];
  goals.forEach((g) => {
    if (goal && g.id !== goal.id) return;
    const done = new Set((g.readings || []).map((r) => r.chapter));
    [...new Set(g.chapters.map(getBook))].forEach((bk) => {
      const chs = g.chapters.filter((c) => getBook(c) === bk);
      const readN = chs.filter((c) => done.has(c)).length;
      if (readN === 0 || readN === chs.length) return;
      const last = (g.readings || []).filter((r) => isTrackedReading(r) && getBook(r.chapter) === bk).map((r) => r.date).sort().pop();
      if (last && last < weekAgo) stuckBooks.push({ book: bk, goal: g.name, lastRead: last, done: readN, total: chs.length });
    });
  });

  // Plan pace & forecast.
  let plan = null;
  if (goal) {
    const done = new Set((goal.readings || []).map((r) => r.chapter));
    const total = goal.chapters.length;
    const remaining = Math.max(0, total - done.size);
    const last30 = new Set((goal.readings || []).filter((r) => isTrackedReading(r) && r.date >= addDays(today, -29)).map((r) => r.chapter)).size;
    const pace = last30 / 30;
    const projected = remaining === 0 ? today : pace > 0 ? addDays(today, Math.ceil(remaining / pace)) : null;
    const daysLeft = goal.targetDate ? Math.max(1, daysBetween(today, goal.targetDate) + 1) : null;
    const needed = goal.targetDate ? remaining / daysLeft : null;

    // Cumulative progress over time (backfill lands on the plan's start day).
    const start = goal.createdAt || (goal.readings || []).map((r) => r.date).filter(Boolean).sort()[0] || today;
    const perDay = {};
    const seen = new Set();
    [...(goal.readings || [])].sort((a, b) => (a.ts || 0) - (b.ts || 0)).forEach((r) => {
      if (seen.has(r.chapter)) return;
      seen.add(r.chapter);
      const d = r.backfilled || !r.date ? start : r.date < start ? start : r.date;
      inc(perDay, d);
    });
    const cumulative = [];
    let run = 0;
    const span = Math.max(1, daysBetween(start, today));
    const step = Math.max(1, Math.ceil(span / 120));
    for (let d = start, i = 0; d <= today; d = addDays(d, 1), i++) {
      run += perDay[d] || 0;
      if (i % step === 0 || d === today) cumulative.push({ date: d, value: run });
    }
    plan = { goal, total, done: done.size, remaining, pct: total ? done.size / total : 0, pace, projected, needed, daysLeft, cumulative, start };
  }

  const tc = topEntry(chCount), tb = topEntry(bookCount), td = topEntry(dayCount), tm = topEntry(monthCount), tw = topEntry(weekCount);
  const hourTop = hours.some(Boolean) ? hours.indexOf(Math.max(...hours)) : null;
  const weekend = dow[0] + dow[6];

  return {
    today, goal, rangeDef, rangeStart,
    events, allEvents, completedSet, dayCount, allDayCount, streak,
    totals: {
      readings: events.length,
      uniqueChapters: new Set(events.map((e) => e.chapter)).size,
      activeDays,
      avgPerActiveDay: activeDays ? events.length / activeDays : 0,
      completed: completedSet.size,
      pctBible: completedSet.size / TOTAL_CHAPTERS,
      booksTouched: new Set([...completedSet].map(getBook)).size,
      estMinutes: Math.round(events.length * 4.2),
      estWords: completedSet.size * 650,
      weekendPct: events.length ? weekend / events.length : 0,
      longestGap,
    },
    records: {
      topChapter: tc, topBook: tb, topDay: td, topMonth: tm, topWeek: tw, hourTop,
      favDow: events.length ? dow.indexOf(Math.max(...dow)) : null,
    },
    weekly, heatmap, dow, hours,
    bookCoverage, categoryCoverage, testament, booksFinished,
    stuckBooks, plan,
  };
}

export function readTodayCount(goals, randomReadings) {
  const t = localDateStr();
  const chs = new Set();
  goals.forEach((g) => (g.readings || []).forEach((r) => { if (!r.backfilled && r.date === t) chs.add(r.chapter); }));
  randomReadings.forEach((r) => { if (r.date === t) chs.add(r.chapter); });
  return chs.size;
}
