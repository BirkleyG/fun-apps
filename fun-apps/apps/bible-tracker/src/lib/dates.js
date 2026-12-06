// All dates are local calendar days ("YYYY-MM-DD" in the reader's own time zone).
// Earlier versions used toISOString(), which is UTC — an evening reading in the US
// was recorded as the next day and quietly broke streaks.
const pad = (n) => String(n).padStart(2, "0");

export const localDateStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = () => localDateStr();
export const parseDate = (s) => new Date(`${s}T12:00:00`);
export const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return localDateStr(d); };
export const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);

export function fmtDate(s, opts = { month: "short", day: "numeric", year: "numeric" }) {
  try { return parseDate(s).toLocaleDateString("en-US", opts); } catch { return s; }
}
export const fmtShort = (s) => fmtDate(s, { month: "short", day: "numeric" });
export const fmtMonth = (ym) => { const [y, m] = ym.split("-"); return new Date(+y, +m - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" }); };

/** Monday-start week key for a date string, e.g. "2026-11-30". */
export function weekStart(s) {
  const d = parseDate(s);
  const shift = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - shift);
  return localDateStr(d);
}

export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function greeting(now = new Date()) {
  const h = now.getHours();
  if (h < 5) return "Still up";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
