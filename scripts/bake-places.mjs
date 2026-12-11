// Bakes the buildings around each place (owner, 11 Dec 2026: "show the details of each place like
// how we show the buildings of Makkah and Madinah") into public/data/places-buildings.json.
//
//   node scripts/bake-places.mjs
//
// Source: an Overpass export the owner downloaded (query in project files:
// osm-queries/place-buildings.overpassql), saved as data/raw/places-buildings.json (gitignored).
// OpenStreetMap contributors, ODbL.
//
// Coordinates are this app's scene metres (src/scene/projection.ts), so the app can place them
// straight onto the map. Heights come from `height`, then `building:levels`; otherwise they are
// ESTIMATED (marked est: 1), with a low estimate at the Hajj sites, where most outlines are camp
// and tent blocks, and a mid-rise one in Madinah.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const raw = JSON.parse(readFileSync('data/raw/places-buildings.json', 'utf8'));
const els = raw.elements;

// Same projection as scripts/bake-mountain.mjs (keep in step with src/scene/projection.ts).
const ORIGIN = { lat: 22.95, lon: 39.72 };
const M_PER_LAT = 110574;
const M_PER_LON = Math.cos((ORIGIN.lat * Math.PI) / 180) * 111320;
const r1 = (v) => Math.round(v * 10) / 10;
const toXZ = (p) => [r1((p.lon - ORIGIN.lon) * M_PER_LON), r1(-(p.lat - ORIGIN.lat) * M_PER_LAT)];
const dist = (a, b) => Math.hypot((a.lat - b.lat) * M_PER_LAT, (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180) * 111320);

// Same places and radii as the query; `est` is the estimated height (m) of an untagged building.
const PLACES = {
  quba: { lat: 24.43936, lon: 39.61726, r: 600, est: 12 },
  ghamamah: { lat: 24.46581, lon: 39.60696, r: 400, est: 12 },
  rumah: { lat: 24.50228, lon: 39.61214, r: 600, est: 8 },
  'salman-farm': { lat: 24.4465897, lon: 39.6315533, r: 400, est: 6 },
  tanim: { lat: 21.46771, lon: 39.80137, r: 500, est: 8 },
  mina: { lat: 21.41536, lon: 39.89251, r: 800, est: 4 },
  muzdalifah: { lat: 21.38635, lon: 39.91515, r: 600, est: 4 },
  arafah: { lat: 21.35626, lon: 39.97663, r: 800, est: 4 },
  rahmah: { lat: 21.3548, lon: 39.9841, r: 400, est: 4 },
  nur: { lat: 21.45778, lon: 39.85973, r: 500, est: 6 },
  thawr: { lat: 21.37703, lon: 39.84987, r: 500, est: 6 },
};
// Already drawn by the city files: skip outlines within reach of their centres.
const CITY_FILES = ['makkah-haram', 'madinah-nabawi'].map((f) => {
  const c = JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8'));
  const far = Math.max(...c.buildings.flatMap((b) => [Math.hypot(b.rings[0][0], b.rings[0][1])]));
  return { lat: c.origin.lat, lon: c.origin.lon, r: far + 50 };
});

const num = (v) => {
  const m = /^\s*(-?\d+(?:\.\d+)?)/.exec(v ?? '');
  return m ? parseFloat(m[1]) : null;
};
const LEVEL_HEIGHT = 3.5;
function heightOf(t, est) {
  const h = num(t.height);
  if (h !== null) return { h, est: false };
  const lv = num(t['building:levels']);
  if (lv !== null) return { h: lv * LEVEL_HEIGHT, est: false };
  if (t.building === 'roof') return { h: 5, est: true };
  if (t.building === 'hotel' || t.tourism === 'hotel') return { h: Math.max(est, 30), est: true };
  return { h: est, est: true };
}
const isMosque = (t) => t.amenity === 'place_of_worship' || t.building === 'mosque';
const isHotel = (t) => t.building === 'hotel' || t.tourism === 'hotel' || /hotel/i.test(t['name:en'] ?? t.name ?? '');

const ringOf = (e) => (e.type === 'way' && e.geometry?.length >= 4 ? [e.geometry] : (e.members ?? []).filter((m) => m.role === 'outer' && m.geometry?.length >= 4).map((m) => m.geometry));
const centreOf = (ring) => ({
  lat: ring.slice(0, -1).reduce((s, p) => s + p.lat, 0) / (ring.length - 1),
  lon: ring.slice(0, -1).reduce((s, p) => s + p.lon, 0) / (ring.length - 1),
});

const out = { source: 'OpenStreetMap contributors, ODbL', osmTimestamp: raw.osm3s?.timestamp_osm_base, places: {} };
const seen = new Set();
for (const [id, p] of Object.entries(PLACES)) {
  const buildings = [];
  let estimated = 0;
  for (const e of els) {
    const t = e.tags ?? {};
    if (!t.building) continue;
    for (const ring of ringOf(e)) {
      const c = centreOf(ring);
      if (dist(c, p) > p.r + 50) continue;
      if (CITY_FILES.some((city) => dist(c, city) < city.r)) continue;
      const key = `${e.type}/${e.id}/${ring[0].lat}`;
      if (seen.has(key)) continue; // nearby places share a few outlines
      seen.add(key);
      const { h, est } = heightOf(t, p.est);
      const b = { h: r1(h), c: isMosque(t) ? 'm' : isHotel(t) ? 'h' : 'o', ring: ring.slice(0, -1).flatMap(toXZ) };
      if (est) {
        b.est = 1;
        estimated++;
      }
      buildings.push(b);
    }
  }
  const [x, z] = toXZ(p);
  out.places[id] = { x, z, r: p.r, buildings };
  console.log(id, buildings.length, 'buildings,', estimated, 'with estimated height');
}
mkdirSync('public/data', { recursive: true });
writeFileSync('public/data/places-buildings.json', JSON.stringify(out));
