import { useEffect, useSyncExternalStore } from "react";

/* Today's exchange rates: units of each currency for one US dollar. Free daily figures that need no key. */

const KEY = "coin-atlas:rates";
const PATH = "v1/currencies/usd.min.json";
const FRESH = 12 * 3600e3;
let rates = null; // { date: "2026-12-26", usd: { mnt: 3624 }, at }
try { rates = JSON.parse(localStorage.getItem(KEY)); } catch { /* none kept */ }
let asking = false;
let tried = 0;
const subs = new Set();

async function load() {
  if (asking || (rates && Date.now() - rates.at < FRESH) || Date.now() - tried < 60e3) return;
  asking = true;
  tried = Date.now();
  const day = new Date().toISOString().slice(0, 10); // a new address each day, or the browser would keep last week's
  for (const base of ["https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/", "https://latest.currency-api.pages.dev/"]) {
    try {
      const r = await fetch(`${base}${PATH}?${day}`, { signal: AbortSignal.timeout(12_000), credentials: "omit", referrerPolicy: "no-referrer" });
      const { date, usd } = await r.json();
      if (!(usd?.eur > 0)) throw new Error("no rates");
      rates = { date, usd, at: Date.now() };
      try { localStorage.setItem(KEY, JSON.stringify(rates)); } catch { /* full */ }
      subs.forEach((f) => f());
      break;
    } catch { /* try the next; without either, the last known rates stay, with their date */ }
  }
  asking = false;
}

export function useRates(wanted) {
  const now = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => rates);
  useEffect(() => { if (wanted) load(); }, [wanted]);
  return wanted ? now : null;
}
