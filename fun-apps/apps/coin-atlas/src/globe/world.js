import { feature, mesh, neighbors } from "topojson-client";
import { geoArea, geoCentroid, geoEquirectangular, geoPath } from "d3-geo";
import topo from "world-atlas/countries-50m.json";
import { BY_ID } from "../data/countries";

export const TEX_W = 4096;
export const TEX_H = 2048;
const RAD = Math.PI / 180;

// Period pigments. Neighbours never share one, like a hand-coloured political map.
export const PIGMENTS = [
  { name: "Cinnabar", hex: "#cf4527" },
  { name: "Lapis", hex: "#2f62bd" },
  { name: "Malachite", hex: "#2a9466" },
  { name: "Orpiment", hex: "#d99a2b" },
  { name: "Tyrian", hex: "#8e3d80" },
  { name: "Verdigris", hex: "#45aca0" },
  { name: "Madder", hex: "#bd4a68" },
  { name: "Sienna", hex: "#b3622f" },
];

// Map shapes with no ISO id of their own, folded into the issuer collectors file them under.
const UNNUMBERED = { Kosovo: 983, Somaliland: 706, "N. Cyprus": 196, "Siachen Glacier": 356 };

export const unit = (lon, lat) => {
  const c = Math.cos(lat * RAD);
  return [c * Math.cos(lon * RAD), c * Math.sin(lon * RAD), Math.sin(lat * RAD)];
};
export const chord = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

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

  const borders = mesh(topo, topo.objects.countries);
  const land = feature(topo, topo.objects.land);
  world = { places, borders, bordersPath: new Path2D(path(borders)), landPath: new Path2D(path(land)) };
  return world;
}
