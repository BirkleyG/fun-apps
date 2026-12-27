import { useSyncExternalStore } from "react";

// Kept on this device only. The agent key must never go to Firestore, which both people can read.
const KEY = "coin-atlas:prefs";
const DEFAULTS = {
  agent: "devon", claudeKey: "", model: "claude-opus-5-6", agentUrl: "", agentToken: "",
  showValue: true, flat: false, shoot: "coin",
};
const read = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    // Once: phones set up before Devon was connected move over, unless they use their own Claude key or agent.
    if (!saved.devonSet && ["off", "inbox"].includes(saved.agent)) saved.agent = "devon";
    return { ...DEFAULTS, ...saved, devonSet: true };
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
