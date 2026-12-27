import { BY_A2, BY_ID, CONTINENTS } from "../data/countries";
import { HISTORICAL, HIST_BY_ID, SAME_AS } from "../data/historical";

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const text = (v) => (v === null || v === undefined ? "" : String(v).trim());
export const num = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/* ---------- issuers: a country today, or a state that no longer exists ---------- */

export function countryIssuer(id) {
  const c = BY_ID.get(Number(id));
  return c && { type: "country", id: c.id, name: c.name, continent: c.continent, home: c.id, ids: [c.id], a2: c.a2 };
}
export function historicalIssuer(id, name, applies) {
  if (SAME_AS[id]) return historicalIssuer(SAME_AS[id]);
  const h = HIST_BY_ID.get(id);
  const ids = applies?.length ? applies.map(Number) : h?.applies || [];
  const home = h?.home && ids.includes(h.home) ? h.home : ids[0];
  return {
    type: "historical", id, name: h?.name || name || "Historical state", years: h?.years,
    continent: BY_ID.get(home)?.continent, home, ids,
  };
}
export const issuerKey = (i) => (i ? `${i.type}:${i.id}` : "");
export const issuerFromKey = (key) => {
  const [type, ...rest] = (key || "").split(":");
  const id = rest.join(":");
  return type === "country" ? countryIssuer(id) : type === "historical" && HIST_BY_ID.has(id) ? historicalIssuer(id) : null;
};

const plain = (s) => text(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const ALIASES = {
  usa: "US", "united states of america": "US", uk: "GB", "great britain": "GB", england: "GB", czechia: "CZ",
  holland: "NL", turkiye: "TR", korea: "KR", "ivory coast": "CI", "cape verde": "CV", swaziland: "SZ", macao: "MO",
  "democratic republic of the congo": "CD", "united arab emirates": "AE", "hong kong sar": "HK", eire: "IE",
};
/** Turn whatever an agent said ("NO", "Norway", "soviet-union", "USSR") into an issuer we know. */
export function findIssuer(code, name) {
  const c = text(code);
  if (HIST_BY_ID.has(c.toLowerCase())) return historicalIssuer(c.toLowerCase());
  const a2 = BY_A2.get(c.toUpperCase());
  if (a2) return countryIssuer(a2.id);
  for (const raw of [name, code]) {
    const q = plain(raw);
    if (!q) continue;
    if (["ussr", "cccp"].includes(q)) return historicalIssuer("soviet-union");
    const h = HISTORICAL.find((x) => plain(x.name) === q || x.id === q.replace(/ /g, "-"));
    if (h) return historicalIssuer(h.id);
    if (ALIASES[q]) return countryIssuer(BY_A2.get(ALIASES[q]).id);
    for (const k of BY_ID.values()) if (plain(k.name) === q) return countryIssuer(k.id);
  }
  return null;
}

/* ---------- entries (what is stored) ⇄ pieces (what the screens use) ---------- */

const entryIssuer = (e) =>
  e.isHistorical ? historicalIssuer(e.entityId, e.entityName, e.appliesTo) : countryIssuer(e.countryId) || null;

function sides(photos) {
  const list = (photos || []).filter((p) => p?.url || p?.sample);
  const front = list.find((p) => p.side === "front") || list.find((p) => !p.side);
  const back = list.find((p) => p.side === "back") || list.find((p) => !p.side && p !== front);
  return { front: front || null, back: back || null };
}

export function toPieces(entries) {
  const pieces = [];
  const queue = [];
  entries.forEach((entry) => {
    const issuer = entryIssuer(entry);
    const items = entry.items || [];
    items.forEach((item) => {
      // Older entries kept one set of photos for the whole entry.
      const own = sides(item.photos);
      const photos = own.front || own.back ? own : sides(entry.photos);
      const piece = {
        key: `${entry.id}:${item.id}`, entryId: entry.id, itemId: item.id, entry, issuer,
        kind: item.type === "bill" ? "bill" : "coin",
        name: text(item.denomination), year: text(item.year), circa: !!item.circa,
        metal: text(item.metal), weight: num(item.weight), diameter: num(item.diameter),
        blurb: text(item.blurb), facts: item.facts || [], notes: text(item.notes),
        value: item.value && num(item.value.high) !== null ? item.value : null,
        photos, by: entry.contributorName || entry.contributor || "", byId: entry.contributorId || null,
        date: entry.date || "",
      };
      if (entry.status === "review") queue.push({ ...piece, guess: entry.guess || null, agent: entry.agent || null });
      else pieces.push(piece);
    });
  });
  pieces.sort((a, b) => (a.date < b.date ? 1 : -1));
  queue.sort((a, b) => (a.date > b.date ? 1 : -1));
  return { pieces, queue };
}

export const issuerFields = (issuer) => ({
  isHistorical: issuer?.type === "historical",
  countryId: issuer?.type === "country" ? issuer.id : null,
  entityId: issuer?.type === "historical" ? issuer.id : null,
  entityName: issuer?.name || null,
  appliesTo: issuer?.type === "historical" ? issuer.ids : [],
});

/** The photos of a piece as they are stored, each with the turn it is shown at. */
export const photosOf = (p) => ["front", "back"].filter((s) => p.photos[s]).map((s) => ({ ...p.photos[s], side: s }));
/** What the agent said about which way up the photos are, unless a person has already turned them. */
export function upright(photos, g) {
  const set = (photo, turn) => (photo && turn && photo.turn === undefined ? { ...photo, turn } : photo);
  return { front: set(photos.front, g?.turn_front), back: set(photos.back, g?.turn_back) };
}

/** Editable form values ⇄ the stored item. */
export const toForm = (p) => ({
  kind: p.kind, name: p.name, issuer: issuerKey(p.issuer), year: p.year, circa: p.circa, metal: p.metal,
  weight: p.weight ?? "", diameter: p.diameter ?? "", blurb: p.blurb, notes: p.notes,
  low: p.value?.low ?? "", high: p.value?.high ?? "", basis: p.value?.basis || "collector estimate",
  valueConfidence: p.value?.confidence || "low", byId: p.byId || "",
});
export const guessToForm = (g, base) => ({
  ...base, kind: g.kind, name: g.name, issuer: issuerKey(findIssuer(g.issuer_code, g.issuer_name)),
  year: g.year, circa: g.year_is_approximate, metal: g.metal, weight: g.weight_g ?? "", diameter: g.diameter_mm ?? "",
  blurb: g.blurb, low: g.value_low_usd ?? "", high: g.value_high_usd ?? "", basis: g.value_basis,
  valueConfidence: g.value_confidence,
});
export function formToItem(form, item) {
  const low = num(form.low);
  const high = num(form.high);
  const ends = [low ?? high, high ?? low].sort((a, b) => a - b);
  return {
    ...item, type: form.kind, denomination: text(form.name), year: text(form.year), circa: !!form.circa,
    metal: text(form.metal), weight: num(form.weight), diameter: num(form.diameter), blurb: text(form.blurb),
    notes: text(form.notes),
    value: ends[0] === null ? null : { low: ends[0], high: ends[1], basis: form.basis, confidence: form.valueConfidence },
  };
}

/* ---------- what the map and the counters show ---------- */

export function territories(pieces) {
  const t = new Map();
  pieces.forEach((p) => {
    p.issuer?.ids.forEach((id) => {
      const s = t.get(id) || { count: 0, modern: 0, past: new Set() };
      s.count += 1;
      if (p.issuer.type === "country") s.modern += 1;
      else s.past.add(p.issuer.id);
      t.set(id, s);
    });
  });
  t.forEach((s) => {
    s.historical = !s.modern;
  });
  return t;
}

/** Which historical states are in the collection: id → pieces. */
export function pastHeld(pieces) {
  const m = new Map();
  pieces.forEach((p) => { if (p.issuer?.type === "historical") m.set(p.issuer.id, (m.get(p.issuer.id) || 0) + 1); });
  return m;
}

export const yearNumber = (y) => {
  const m = text(y).match(/\d{3,4}/);
  if (!m) return null;
  return /bc/i.test(y) ? -Number(m[0]) : Number(m[0]);
};
export const showYear = (p) => (p.year ? `${p.circa ? "c. " : ""}${p.year}` : "Undated");

export function summary(pieces) {
  const issuers = new Map();
  let low = 0;
  let high = 0;
  let valued = 0;
  pieces.forEach((p) => {
    if (p.issuer) issuers.set(issuerKey(p.issuer), p.issuer);
    if (p.value) {
      low += p.value.low;
      high += p.value.high;
      valued += 1;
    }
  });
  const continents = new Set([...issuers.values()].map((i) => i.continent).filter(Boolean));
  return { items: pieces.length, countries: issuers.size, issuers, continents, low, high, valued };
}

export const money = (n) =>
  n >= 100 ? `$${Math.round(n).toLocaleString("en-US")}` : n >= 10 ? `$${Math.round(n)}` : `$${n.toFixed(2)}`;
export const range = (low, high) => (low === high ? money(low) : `${money(low)} – ${money(high)}`);
export const isStandout = (p) => !!p.value && p.value.high >= 50;

/** The one milestone worth interrupting for, if adding `issuer` just crossed one. */
export function milestone(before, after, issuer) {
  if (issuer?.continent && !before.continents.has(issuer.continent)) {
    const n = after.continents.size;
    return { title: `First from ${CONTINENTS[issuer.continent]}`, text: n === 6 ? "All six continents are lit." : `${n} of 6 continents lit.` };
  }
  const c = [150, 100, 75, 50, 25, 10].find((n) => before.countries < n && after.countries >= n);
  if (c) return { title: `${c} countries`, text: "The night side is getting smaller." };
  const i = [1000, 750, 500, 250, 100, 50, 10].find((n) => before.items < n && after.items >= n);
  if (i) return { title: `${i} pieces catalogued`, text: "Every one of them in its place." };
  return null;
}
