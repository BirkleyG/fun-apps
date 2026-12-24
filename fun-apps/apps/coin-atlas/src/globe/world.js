import { feature, mesh, neighbors } from "topojson-client";
import { geoArea, geoCentroid, geoContains, geoEquirectangular, geoPath } from "d3-geo";
import topo from "world-atlas/countries-50m.json";
import { BY_ID } from "../data/countries";
import { HISTORICAL } from "../data/historical";

export const TEX_W = 4096;
export const TEX_H = 2048;
const RAD = Math.PI / 180;

// Period pigments. Neighbours never share one, like a hand-coloured political map.
/*
  What laboratories have found on hand-coloured maps of the 1600s: vermilion, azurite, copper green, organic yellow,
  verditer, insect-dye pink, and violet mixed from azurite and that pink (Hofmann 2026 on Vienna atlases; Lange and
  van der Linde 2023; Harry Ransom Center on Blaeu's world map).
*/
export const PIGMENTS = [
  { name: "Vermilion", hex: "#c5482c" },
  { name: "Azurite", hex: "#41699b" },
  { name: "Copper green", hex: "#4b8a60" },
  { name: "Gamboge", hex: "#d8a53c" },
  { name: "Azurite over carmine", hex: "#7d5488" },
  { name: "Verditer", hex: "#62a096" },
  { name: "Carmine", hex: "#bb5168" },
  { name: "Red ochre", hex: "#ab653a" },
];

// Map shapes with no ISO id of their own, folded into the issuer collectors file them under.
const UNNUMBERED = { Kosovo: 983, Somaliland: 706, "N. Cyprus": 196, "Siachen Glacier": 356 };

export const unit = (lon, lat) => {
  const c = Math.cos(lat * RAD);
  return [c * Math.cos(lon * RAD), c * Math.sin(lon * RAD), Math.sin(lat * RAD)];
};
export const chord = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/*
  States that held only part of a modern country. Each cut is a line across the country (lon, lat, approximate);
  `inside` is a point that belongs to the state.
*/
const INNER_GERMAN = [[10.9, 53.95], [10.75, 53.6], [10.6, 53.37], [11.2, 53.08], [11.6, 53.03], [10.95, 52.85], [10.95, 52.45], [11.0, 52.05], [10.6, 51.9], [10.65, 51.6], [10.2, 51.4], [9.95, 51.38], [10.2, 51.0], [10.05, 50.6], [10.5, 50.38], [10.75, 50.3], [11.25, 50.35], [11.35, 50.52], [11.8, 50.4], [12.1, 50.32]];
const PARTS = {
  east: { id: 276, cut: INNER_GERMAN, inside: [12.4, 52.0], islands: (lon) => lon > 11.6 },
  west: { id: 276, cut: INNER_GERMAN, inside: [9.0, 50.0], islands: (lon) => lon <= 11.6 },
  "south-vietnam": { id: 704, cut: [[107.1, 17.0], [106.6, 17.0]], inside: [108.2, 13.2], islands: (_, lat) => lat < 17 },
  "south-yemen": { id: 887, cut: [[43.5, 12.7], [44.3, 13.4], [45.1, 14.0], [45.5, 14.8], [46.3, 15.6], [46.4, 17.2]], inside: [48.5, 15.5], islands: () => true },
};
function cutOut({ id, cut, inside, islands }, places) {
  const p = places.get(id);
  const ring = p.main.coordinates[0].slice(0, -1);
  const near = (q) => ring.reduce((best, r, i) => { const d = Math.hypot(r[0] - q[0], r[1] - q[1]); return d < best[0] ? [d, i] : best; }, [1e9, 0])[1];
  const [a, b] = [near(cut[0]), near(cut.at(-1))];
  const walk = (from, to) => { const out = []; for (let i = from; ; i = (i + 1) % ring.length) { out.push(ring[i]); if (i === to) return out; } };
  const halves = [[...walk(b, a), ...cut.slice(1, -1)], [...walk(a, b), ...cut.slice(1, -1).reverse()]].map((r) => ({ type: "Polygon", coordinates: [[...r, r[0]]] }));
  const main = halves.find((h) => geoContains(h, inside)) || p.main;
  const rest = p.features.flatMap((f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates))
    .filter((c) => c !== p.main.coordinates && islands(...geoCentroid({ type: "Polygon", coordinates: c })));
  return { main, shape: { type: "MultiPolygon", coordinates: [main.coordinates, ...rest] } };
}

/** Fewer points, for drawing sixty times a second. Islets too small to matter are dropped. */
function coarsen(g, step = 0.55) {
  const lines = g.type === "MultiPolygon" ? g.coordinates.flat() : g.coordinates;
  const coordinates = lines.map((l) => {
    let last = l[0];
    return l.filter((q, i) => {
      if (i && i < l.length - 1 && Math.hypot((q[0] - last[0]) * Math.cos(q[1] * RAD), q[1] - last[1]) < step) return false;
      last = q;
      return true;
    });
  }).filter((l) => l.length > 3 || Math.hypot(l[0][0] - l.at(-1)[0], l[0][1] - l.at(-1)[1]) > 0.2);
  return { type: "MultiLineString", coordinates };
}

let world;
export function getWorld() {
  if (world) return world;
  const geometries = topo.objects.countries.geometries;
  const features = feature(topo, topo.objects.countries).features;
  const idOf = (g) => (g.id === undefined ? UNNUMBERED[g.properties?.name] ?? -1 : +g.id);

  const proj = geoEquirectangular()
    .scale(TEX_W / (2 * Math.PI))
    .translate([TEX_W / 2, TEX_H / 2])
    .precision(0.3);
  const path = geoPath(proj);

  // Greedy colouring, biggest countries first so they set the tone.
  const adj = neighbors(geometries);
  const order = features.map((f, i) => [geoArea(f), i]).sort((a, b) => b[0] - a[0]);
  const colour = new Array(features.length).fill(-1);
  const used = PIGMENTS.map(() => 0);
  order.forEach(([, i]) => {
    const taken = new Set(adj[i].map((n) => colour[n]));
    const pick = PIGMENTS.map((_, k) => k)
      .filter((k) => !taken.has(k))
      .sort((a, b) => used[a] - used[b] || ((a * 7 + i) % 8) - ((b * 7 + i) % 8))[0];
    colour[i] = pick ?? i % PIGMENTS.length;
    used[colour[i]] += 1;
  });

  const places = new Map();
  features.forEach((f, i) => {
    const id = idOf(geometries[i]);
    const p = places.get(id) || { id, features: [], area: 0, pigment: PIGMENTS[colour[i]], best: 0 };
    p.features.push(f);
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    polys.forEach((coordinates) => {
      const poly = { type: "Polygon", coordinates };
      const a = geoArea(poly);
      p.area += a;
      if (a > p.best) {
        p.best = a;
        p.main = poly;
        p.pigment = PIGMENTS[colour[i]];
      }
    });
    places.set(id, p);
  });

  places.forEach((p) => {
    [p.lon, p.lat] = geoCentroid(p.main);
    const c = unit(p.lon, p.lat);
    // How far paint has to run from the middle to reach the edge of the mainland, and of everything.
    const reach = (rings) => rings.reduce((m, pt) => Math.max(m, chord(c, unit(pt[0], pt[1]))), 0);
    p.mainR = reach(p.main.coordinates[0]);
    p.fullR = reach(
      p.features.flatMap((f) =>
        f.geometry.type === "Polygon" ? f.geometry.coordinates[0] : f.geometry.coordinates.flatMap((q) => q[0])
      )
    );
    p.path = new Path2D(p.features.map((f) => path(f)).join(""));
    p.tiny = p.area < 0.00012; // roughly 5,000 km²
  });

  // Issuers the 1:50m map leaves out entirely (Gibraltar, Tuvalu) still get a marker.
  BY_ID.forEach((c, id) => {
    if (!places.has(id)) {
      places.set(id, {
        id, lon: c.lon, lat: c.lat, features: [], tiny: true, mainR: 0.01, fullR: 0.01,
        pigment: PIGMENTS[id % PIGMENTS.length], path: null,
      });
    }
  });

  // Historical states: one outline round everything they held, with today's internal borders dissolved.
  const regions = new Map();
  HISTORICAL.forEach((h) => {
    const home = places.get(h.home);
    const r = { id: h.id, hex: PIGMENTS[h.paint].hex, ids: h.applies, lon: home.lon, lat: home.lat };
    if (h.part) {
      const { main, shape } = cutOut(PARTS[h.part], places);
      [r.lon, r.lat] = geoCentroid(main);
      r.shape = shape;
      r.outline = shape;
    } else {
      const held = new Set(h.applies);
      r.outline = mesh(topo, { type: "GeometryCollection", geometries: geometries.filter((g) => held.has(idOf(g))) }, (a, b) => a === b);
    }
    const c = unit(r.lon, r.lat);
    r.R = h.part
      ? r.shape.coordinates[0][0].reduce((m, q) => Math.max(m, chord(c, unit(...q))), 0)
      : Math.min(1.3, Math.max(...h.applies.map((id) => { const q = places.get(id); return chord(c, unit(q.lon, q.lat)) + q.mainR; })));
    r.path = h.part ? new Path2D(path(r.shape)) : null;
    r.coarse = coarsen(r.outline);
    regions.set(h.id, r);
  });

  const borders = mesh(topo, topo.objects.countries);
  const land = feature(topo, topo.objects.land);
  world = { places, regions, borders, bordersPath: new Path2D(path(borders)), landPath: new Path2D(path(land)) };
  return world;
}
