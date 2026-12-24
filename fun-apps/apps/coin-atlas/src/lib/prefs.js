import { useSyncExternalStore } from "react";

// Kept on this device only. The agent key must never go to Firestore, which both people can read.
const KEY = "coin-atlas:prefs";
const DEFAULTS = {
  agent: "off", claudeKey: "", model: "claude-opus-5-6", agentUrl: "", agentToken: "",
  showValue: true, flat: false,
};
const read = () => {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return DEFAULTS;
  }
};
let prefs = read();
const subs = new Set();
export const getPrefs = () => prefs;
export function setPrefs(patch) {
  prefs = { ...prefs, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch { /* private browsing: lasts until the tab closes */ }
  subs.forEach((f) => f());
}
export const usePrefs = () =>
  useSyncExternalStore((f) => {
    subs.add(f);
    return () => subs.delete(f);
  }, getPrefs);
