// Everything the reader sees is in local time. Sessions are stored as ISO strings.
export const DAY = 86400000;
const pad = (n) => String(n).padStart(2, "0");

export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => dayKey(new Date());

export function parseDay(key) {
  const [y, m, d] = String(key).slice(0, 10).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function dayOf(stamp) {
  const s = String(stamp || "");
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? "" : dayKey(d);
}

export function addDays(key, n) {
  const d = parseDay(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

export const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / DAY);

export function weekStart(key) {
  return addDays(key, -((parseDay(key).getDay() + 6) % 7));
}

// Value for <input type="datetime-local">, in local time.
export function toLocalInput(stamp) {
  const d = stamp ? new Date(stamp) : new Date();
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  return `${dayKey(safe)}T${pad(safe.getHours())}:${pad(safe.getMinutes())}`;
}

export function fmtDay(key, opts) {
  if (!key) return "";
  const d = parseDay(key);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, opts || { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
}

export function fmtRelative(key) {
  const n = daysBetween(key, today());
  if (n === 0) return "Today";
  if (n === 1) return "Yesterday";
  if (n > 1 && n < 7) return parseDay(key).toLocaleDateString(undefined, { weekday: "long" });
  return fmtDay(key);
}

export function fmtMinutes(m) {
  if (!m && m !== 0) return "–";
  const h = Math.floor(m / 60);
  const r = Math.round(m % 60);
  return h > 0 ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`;
}

export const fmtNum = (n) => Math.round(n).toLocaleString();
export const plural = (n, one, many = `${one}s`) => `${fmtNum(n)} ${n === 1 ? one : many}`;
