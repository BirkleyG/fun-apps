/* Progress on this device. Cloud copy is handled in net.js. */
import { MIX_IDS, STICKERS } from "../game/data.js";

const PROFILE = "emojiBattle2.profile";
const GAME = "emojiBattle5.game";
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

// Mixes found before the evolving lines existed still count.
const albumOf = (p) => (p.album ? p.album.filter((id) => STICKERS.includes(id)) : (p.stickers || []).filter((id) => MIX_IDS.includes(id)));
const EMPTY = { album: null, name: null, deck: null, runs: 0, crowns: { chill: 0, normal: 0, spicy: 0 }, daily: {}, muted: false };
export const loadProfile = () => { const p = read(PROFILE) || {}; return { ...EMPTY, ...p, album: albumOf(p), crowns: { ...EMPTY.crowns, ...p.crowns } }; };
export const saveProfile = (p) => write(PROFILE, p);
export const loadGame = () => read(GAME);
export const saveGame = (g) => write(GAME, g);
export const loadMatch = (id) => read(`emojiBattle5.match.${id}`);
export const saveMatch = (id, v) => write(`emojiBattle5.match.${id}`, v);

/* Your own teams, by round. They come back as opponents, and are what gets shared when you are signed in. */
const PAST = "emojiBattle5.past";
export const loadPast = (round) => read(PAST)?.[round] || [];
export function addPast(round, entry) {
  const all = read(PAST) || {};
  all[round] = [entry, ...(all[round] || [])].slice(0, 8);
  write(PAST, all);
  return all[round];
}

/** Combine two copies of progress without losing anything from either. */
export function mergeProfiles(a, b) {
  if (!b) return a;
  const crowns = {};
  Object.keys(EMPTY.crowns).forEach((k) => { crowns[k] = Math.max(a.crowns?.[k] || 0, b.crowns?.[k] || 0); });
  return { ...a, name: a.name || b.name || null, deck: a.deck || b.deck || null, album: [...new Set([...a.album, ...albumOf(b)])], runs: Math.max(a.runs || 0, b.runs || 0), crowns, daily: { ...b.daily, ...a.daily } };
}
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
