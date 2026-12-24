// Bakes the road map (owner, 11 Dec 2026: "swap the smooth map with a road map", drawn by us from
// OpenStreetMap) into public/data/roads-makkah.json and roads-madinah.json.
//
//   node scripts/bake-roads.mjs
//
// Source: an Overpass export the owner downloaded (project files: osm-queries/road-map.overpassql),
// saved as data/raw/road-map.json (gitignored). OpenStreetMap contributors, ODbL.
// Streets, parks, farms, grass, water and cemeteries within 16 km of each mosque, in this app's
// scene metres (src/scene/projection.ts), simplified to within 1.5 m.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const els = JSON.parse(readFileSync('data/raw/road-map.json', 'utf8')).elements;

// Same projection as scripts/bake-mountain.mjs (keep in step with src/scene/projection.ts).
const ORIGIN = { lat: 22.95, lon: 39.72 };
const M_PER_LAT = 110574;
const M_PER_LON = Math.cos((ORIGIN.lat * Math.PI) / 180) * 111320;
const toXZ = (p) => [(p.lon - ORIGIN.lon) * M_PER_LON, -(p.lat - ORIGIN.lat) * M_PER_LAT];

// Road classes, drawn from the bottom up: m = motorway/trunk, p = primary, s = secondary/tertiary,
// r = residential/unclassified/living street, v = service, w = pedestrian.
const ROAD = {
  motorway: 'm', trunk: 'm', motorway_link: 'm', trunk_link: 'm',
  primary: 'p', primary_link: 'p',
  secondary: 's', secondary_link: 's', tertiary: 's', tertiary_link: 's',
  residential: 'r', unclassified: 'r', living_street: 'r',
  service: 'v', pedestrian: 'w',
};
const areaOf = (t) =>
  t.natural === 'water' ? 'water' : t.leisure === 'park' || t.landuse === 'grass' ? 'green' : t.landuse === 'orchard' || t.landuse === 'farmland' ? 'farm' : t.landuse === 'cemetery' ? 'cemetery' : null;

/** Douglas-Peucker on [x, z] points. */
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, az] = pts[a], [bx, bz] = pts[b];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
    let best = -1, far = tol;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - ax) * dz - (pts[i][1] - az) * dx) / len;
      if (d > far) { far = d; best = i; }
    }
    if (best > 0) {
      keep[best] = 1;
      stack.push([a, best], [best, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}
const pack = (pts) => pts.flatMap(([x, z]) => [Math.round(x), Math.round(z)]);

const CITIES = { makkah: { lat: 21.42252, lon: 39.82619 }, madinah: { lat: 24.46865, lon: 39.61117 } };
for (const [key, c] of Object.entries(CITIES)) {
  const out = { source: 'OpenStreetMap contributors, ODbL', roads: { m: [], p: [], s: [], r: [], v: [], w: [] }, areas: { water: [], green: [], farm: [], cemetery: [] } };
  let n = 0;
  for (const e of els) {
    const g = e.geometry;
    if (!g?.length) continue;
    if (Math.abs(g[0].lat - c.lat) > 0.3) continue; // the other city
    const t = e.tags ?? {};
    if (t.tunnel && t.tunnel !== 'no') continue;
    const pts = simplify(g.map(toXZ), 1.5);
    const cls = ROAD[t.highway];
    if (cls && t.area !== 'yes') {
      out.roads[cls].push(pack(pts));
      n++;
    } else {
      const a = areaOf(t);
      if (a && g.length >= 4) {
        out.areas[a].push(pack(pts));
        n++;
      }
    }
  }
  mkdirSync('public/data', { recursive: true });
  const json = JSON.stringify(out);
  writeFileSync(`public/data/roads-${key}.json`, json);
  console.log(key, n, 'features,', Math.round(json.length / 1024), 'KB');
}
