import { DAY, addDays, dayOf, dayKey, daysBetween, parseDay, today, weekStart } from "./dates";

const sum = (a) => a.reduce((x, y) => x + y, 0);

export function goalStats(goal, ix) {
  const now = new Date();
  const todayKey = today();
  const { startDate, endDate } = goal;
  const isPages = goal.type === "pages";
  const target = goal.target || 0;
  const inRange = (d) => d && d >= startDate && d <= endDate;

  const start = parseDay(startDate);
  const totalDays = Math.max(1, daysBetween(startDate, endDate) + 1);
  const elapsed = Math.max(0, Math.min(totalDays, (now - start) / DAY));
  const daysLeft = Math.max(0, totalDays - elapsed);

  const sessions = ix.sessions.filter((s) => !s.isCorrection && inRange(dayOf(s.date)));
  const finished = ix.books.filter((b) => inRange(ix.meta(b).finishedAt));

  const pagesPerDay = {};
  for (const s of sessions) {
    const d = dayOf(s.date);
    pagesPerDay[d] = (pagesPerDay[d] || 0) + ix.pages(s);
  }
  // What counts toward this goal each day: pages, or books finished.
  let perDay = pagesPerDay;
  if (!isPages) {
    perDay = {};
    for (const b of finished) perDay[ix.meta(b).finishedAt] = (perDay[ix.meta(b).finishedAt] || 0) + 1;
  }

  const done = sum(Object.values(perDay));
  const percent = target > 0 ? Math.min(100, Math.round((done / target) * 100)) : 0;
  const timePercent = Math.round((elapsed / totalDays) * 100);
  const remaining = Math.max(0, target - done);
  const aheadBy = target > 0 ? done / target - elapsed / totalDays : 0;
  const complete = target > 0 && done >= target;
  const upcoming = startDate > todayKey;
  const over = endDate < todayKey;
  const status = complete
    ? { key: "good", label: "Complete" }
    : upcoming
      ? { key: "flat", label: "Not started" }
      : over
        ? { key: "bad", label: "Ended" }
        : aheadBy >= 0.1
          ? { key: "good", label: "Ahead" }
          : aheadBy >= 0
            ? { key: "good", label: "On track" }
            : aheadBy >= -0.05
              ? { key: "flat", label: "Just behind" }
              : { key: "bad", label: "Behind" };

  const between = (from, to) => sum(Object.entries(perDay).filter(([d]) => d >= from && d <= to).map(([, v]) => v));
  const last7 = between(addDays(todayKey, -6), todayKey);
  const prior7 = between(addDays(todayKey, -13), addDays(todayKey, -7));
  const rate = elapsed > 0 ? done / Math.max(1, elapsed) : 0;
  const needed = daysLeft > 0 ? remaining / Math.max(1, daysLeft) : null;

  const weeks = {};
  for (const [d, v] of Object.entries(perDay)) weeks[weekStart(d)] = (weeks[weekStart(d)] || 0) + v;
  const weekList = Object.entries(weeks).sort((a, b) => b[1] - a[1]);

  const sizes = sessions.map((s) => ({ s, p: ix.pages(s) })).filter((x) => x.p > 0).sort((a, b) => a.p - b.p);

  const weekdays = [0, 0, 0, 0, 0, 0, 0]; // Monday first
  for (const [d, v] of Object.entries(pagesPerDay)) weekdays[(parseDay(d).getDay() + 6) % 7] += v;

  const active = new Set(Object.keys(pagesPerDay).filter((d) => pagesPerDay[d] > 0));
  const elapsedDays = upcoming ? 0 : daysBetween(startDate, over ? endDate : todayKey) + 1;
  let best = 0;
  let run = 0;
  for (let i = 0, d = startDate; i < elapsedDays; i++, d = addDays(d, 1)) {
    run = active.has(d) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  let streak = 0;
  for (let d = active.has(todayKey) ? todayKey : addDays(todayKey, -1); active.has(d); d = addDays(d, -1)) streak++;
  const activeSorted = [...active].sort();
  let gap = 0;
  for (let i = 1; i < activeSorted.length; i++) gap = Math.max(gap, daysBetween(activeSorted[i - 1], activeSorted[i]) - 1);
  const consistency = elapsedDays ? Math.round((active.size / elapsedDays) * 100) : 0;

  const daysToFinish = rate > 0 && remaining > 0 ? remaining / rate : null;
  const projFinish = daysToFinish !== null && daysToFinish < 36500 ? dayKey(new Date(now.getTime() + daysToFinish * DAY)) : null;
  const momentumRatio = prior7 > 0 ? last7 / prior7 : last7 > 0 ? 2 : 1;

  // Running total, one point per day so far.
  const curve = [{ day: 0, value: 0, date: startDate }];
  let running = 0;
  for (let i = 0, d = startDate; i < elapsedDays; i++, d = addDays(d, 1)) {
    running += perDay[d] || 0;
    curve.push({ day: i + 1, value: running, date: d });
  }

  // The goal cut into twelve equal stretches.
  const n = Math.min(12, totalDays);
  const segments = Array.from({ length: n }, (_, i) => {
    const a = Math.round((i * totalDays) / n);
    const b = Math.round(((i + 1) * totalDays) / n);
    const from = addDays(startDate, a);
    const to = addDays(startDate, b - 1);
    const future = from > todayKey;
    return { from, to, future, now: !future && to >= todayKey, value: future ? rate * (b - a) : between(from, to), target: (target * (b - a)) / totalDays };
  });

  const timed = finished.map((b) => ({ book: b, days: ix.meta(b).days })).sort((a, b) => a.days - b.days);
  const allPages = sum(Object.values(pagesPerDay));
  const printPages = sum(sessions.filter((s) => ix.book(s.bookId)?.format === "paged").map((s) => ix.pages(s)));
  const genres = {};
  for (const b of finished) if (b.genre) genres[b.genre] = (genres[b.genre] || 0) + 1;

  return {
    unit: isPages ? "pages" : "books",
    isPages, target, done, percent, timePercent, remaining, aheadBy, status, complete, upcoming, over,
    totalDays, elapsed, daysLeft: over ? 0 : Math.ceil(daysLeft), sessions, finished,
    last7, prior7, rate, needed, goalRate: target / totalDays,
    bestWeek: weekList[0], worstWeek: weekList[weekList.length - 1],
    avgWeek: weekList.length ? done / weekList.length : 0,
    sessionsPerWeek: sessions.length / Math.max(1, elapsed / 7),
    avgSession: sizes.length ? sum(sizes.map((x) => x.p)) / sizes.length : 0,
    medianSession: sizes.length ? sizes[Math.floor(sizes.length / 2)].p : 0,
    longest: sizes[sizes.length - 1],
    weekdays, streak, best, gap, consistency, activeDays: active.size, elapsedDays,
    perActiveDay: active.size ? allPages / active.size : 0,
    projFinish, early: projFinish ? daysBetween(projFinish, endDate) : null,
    projPercent: target > 0 ? Math.round(((done + rate * daysLeft) / target) * 100) : 0,
    momentum: momentumRatio >= 1.1 ? "Speeding up" : momentumRatio <= 0.9 ? "Slowing down" : "Steady",
    confidence: sessions.length >= 15 && consistency >= 50 ? "High" : sessions.length >= 5 ? "Medium" : "Low",
    curve, segments,
    fastest: timed[0], slowest: timed.length > 1 ? timed[timed.length - 1] : null,
    printPercent: allPages > 0 ? Math.round((printPages / allPages) * 100) : null,
    genres: Object.entries(genres).sort((a, b) => b[1] - a[1]),
    topDays: Object.entries(pagesPerDay).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3),
  };
}

const LINES = {
  great: [
    "Outstanding. The shelves bow before you.",
    "You are a reading deity. Please don't replace me.",
    "I've never been so proud and so redundant simultaneously.",
    "A true scholar. The Dewey Decimal System weeps with joy.",
  ],
  fine: [
    "Hmm. Technically on track. Don't get complacent.",
    "You're like a bookmark, technically still in the game.",
    "Not bad. Not great. Solidly bookish.",
    "The shelves are cautiously optimistic about you.",
  ],
  slipping: [
    "The shelves are judging you. They're very disappointed.",
    "I've seen dust bunnies with better reading habits.",
    "Your bookmark hasn't moved. I filed a missing persons report.",
    "The books are starting to feel rejected. Read them.",
  ],
  dire: [
    "THIS IS REALLY BAD. I'm calling the reading police.",
    "Have you considered... just watching TV instead?",
    "I've seen faster progress in a book about watching paint dry.",
    "Sir, this is a library. Not a storage facility for unread books.",
  ],
};
export function librarian(goal, g) {
  const set = g.complete || g.aheadBy >= 0.1 ? LINES.great : g.aheadBy >= -0.05 ? LINES.fine : g.aheadBy >= -0.2 ? LINES.slipping : LINES.dire;
  return set[goal.id ? goal.id.charCodeAt(0) % 4 : 0];
}
