// Bakes the extra map data of the Protomaps trial (owner, 24 Dec 2026: "build it") into
// public/data/protomaps-makkah.json and protomaps-madinah.json: district names, and the building
// outlines outside the areas we already draw.
//
//   go-pmtiles extract https://build.protomaps.com/<date>.pmtiles data/raw/makkah.pmtiles  --bbox=39.671,21.278,39.981,21.567
//   go-pmtiles extract https://build.protomaps.com/<date>.pmtiles data/raw/madinah.pmtiles --bbox=39.453,24.324,39.769,24.613
//   node scripts/bake-protomaps.mjs <date>
//
// <date> is a build listed at https://maps.protomaps.com/builds (kept about a week). The app never
// calls Protomaps itself. Data: OpenStreetMap contributors, ODbL.
//
// Coordinates are metres from the city's mosque, on this app's scene axes. Building heights are the
// mapped ones where there are any; the rest are ESTIMATED (est: 1).
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { PMTiles } from 'pmtiles';
import { VectorTile, classifyRings } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';

// Same projection as src/scene/projection.ts.
const ORIGIN = { lat: 22.95, lon: 39.72 };
const M_PER_LAT = 110574;
const M_PER_LON = Math.cos((ORIGIN.lat * Math.PI) / 180) * 111320;
const Z = 15;
const N = 2 ** Z;
const REACH = 16_000; // the same 16 km as our road map
const half = (v) => Math.round(v * 2) / 2;

const CITIES = {
  makkah: { lat: 21.42252, lon: 39.82619, file: 'makkah-haram' },
  madinah: { lat: 24.46865, lon: 39.61117, file: 'madinah-nabawi' },
};
const ESTIMATE = 12; // m, about three storeys
const CAMP = 4; // m, camp and tent blocks at the Hajj sites (as scripts/bake-places.mjs)
/** Rough boxes of Mina, Muzdalifah and Arafah: [south, north, west, east]. */
const HAJJ_SITES = [
  [21.395, 21.432, 39.872, 39.92],
  [21.36, 21.4, 39.89, 39.94],
  [21.33, 21.37, 39.95, 40.0],
];
// Names left out: the city itself and places the map already names, plus districts that merely share
// a name with a site of Umrah or ziyarah. A second "As Safa" kilometres from the real one could
// mislead a pilgrim.
const SKIP = new Set([
  'مكة', 'المدينة المنورة', 'الحرم', 'الحرم الشريف', 'منى', 'مزدلفة', 'التنعيم', 'جبل النور', 'جبل احد', 'قباء', 'المشاعر', 'المشاعر المقدسة',
  'الصفا', 'المروة', 'زمزم', 'المقام', 'بدر', 'أحد', 'ذو الحليفة',
  'رؤى الحرم', // a development beside the Haram, given as "Haram visions"
]);
const CAMPS = /^مخيمات/; // Hajj camp sectors, only in use during Hajj

class LocalFile {
  constructor(path) {
    this.path = path;
    this.bytes = readFileSync(path);
  }
  getKey() {
    return this.path;
  }
  async getBytes(offset, length) {
    const start = this.bytes.byteOffset + offset;
    return { data: this.bytes.buffer.slice(start, start + length) };
  }
}
const tileX = (lon) => Math.floor(((lon + 180) / 360) * N);
const tileY = (lat) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * N);

const inside = (x, z, ring) => {
  let hit = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [xi, zi, xj, zj] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
};
const centreOf = (ring) => {
  let x = 0, z = 0;
  for (let i = 0; i < ring.length; i += 2) {
    x += ring[i];
    z += ring[i + 1];
  }
  return [(x * 2) / ring.length, (z * 2) / ring.length];
};

const places = Object.values(JSON.parse(readFileSync('public/data/places-buildings.json', 'utf8')).places).filter((p) => p.buildings.length);

for (const [key, c] of Object.entries(CITIES)) {
  const ox = (c.lon - ORIGIN.lon) * M_PER_LON;
  const oz = -(c.lat - ORIGIN.lat) * M_PER_LAT;
  // The areas already drawn, by the city file and the place files, stay theirs.
  const city = JSON.parse(readFileSync(`public/data/${c.file}.json`, 'utf8'));
  const cityReach = Math.max(...city.buildings.map((b) => Math.hypot(b.rings[0][0], b.rings[0][1]))) + 50;
  const drawn = [
    { x: (city.origin.lon - c.lon) * M_PER_LON, z: -(city.origin.lat - c.lat) * M_PER_LAT, r: cityReach },
    ...places.map((p) => ({ x: p.x - ox, z: p.z - oz, r: p.r + 50 })),
  ];

  const tiles = new PMTiles(new LocalFile(`data/raw/${key}.pmtiles`));
  const head = await tiles.getHeader();
  const names = new Map();
  const pieces = new Map(); // building id -> its pieces, one or more per tile
  const marks = []; // hotels and mosques, to colour the buildings they stand in
  for (let tx = tileX(head.minLon); tx <= tileX(head.maxLon); tx++) {
    for (let ty = tileY(head.maxLat); ty <= tileY(head.minLat); ty++) {
      const t = await tiles.getZxy(Z, tx, ty);
      if (!t) continue;
      let bytes = Buffer.from(t.data);
      if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = gunzipSync(bytes);
      const { layers } = new VectorTile(new PbfReader(bytes));
      const at = (layer) => (p) => {
        const lon = ((tx + p.x / layer.extent) / N) * 360 - 180;
        const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (ty + p.y / layer.extent)) / N))) * 180) / Math.PI;
        return [(lon - c.lon) * M_PER_LON, -(lat - c.lat) * M_PER_LAT];
      };
      const each = (name, fn) => {
        const layer = layers[name];
        for (let i = 0; i < (layer?.length ?? 0); i++) fn(layer.feature(i), at(layer), layer);
      };
      each('places', (f, xz) => {
        const [x, z] = xz(f.loadGeometry()[0][0]);
        names.set(f.id, { p: f.properties, x: Math.round(x), z: Math.round(z) });
      });
      each('pois', (f, xz) => {
        const kind = f.properties.kind === 'hotel' ? 'h' : f.properties.kind === 'place_of_worship' ? 'm' : null;
        if (kind && f.type === 1) marks.push({ kind, at: xz(f.loadGeometry()[0][0]) });
      });
      each('buildings', (f, xz, layer) => {
        if (f.type !== 3 || f.properties.kind !== 'building') return;
        const geometry = f.loadGeometry();
        const b = f.bbox();
        // Tiles overlap slightly. A building wholly inside one tile's edge is complete there.
        const whole = b[0] >= 0 && b[1] >= 0 && b[2] <= layer.extent && b[3] <= layer.extent;
        const shapes = classifyRings(geometry).map((poly) => poly.map((r) => r.slice(0, -1).flatMap((p) => xz(p).map(half))));
        const seen = pieces.get(f.id);
        if (seen?.whole) return;
        if (whole || !seen) pieces.set(f.id, { whole, h: f.properties.height, shapes });
        else seen.shapes.push(...shapes);
      });
    }
  }

  const buildings = [];
  let estimated = 0;
  for (const { h, shapes } of pieces.values()) {
    const [x, z] = centreOf(shapes[0][0]);
    if (Math.hypot(x, z) > REACH || drawn.some((d) => Math.hypot(x - d.x, z - d.z) < d.r)) continue;
    const lat = c.lat - z / M_PER_LAT, lon = c.lon + x / M_PER_LON;
    const camp = HAJJ_SITES.some(([s, n, w, e]) => lat > s && lat < n && lon > w && lon < e);
    const kind = marks.find((m) => Math.abs(m.at[0] - x) < 400 && Math.abs(m.at[1] - z) < 400 && shapes.some((s) => inside(m.at[0], m.at[1], s[0])))?.kind ?? 'o';
    const est = !h;
    if (est) estimated++;
    const top = est ? (kind === 'h' ? 30 : camp ? CAMP : ESTIMATE) : Math.round(h * 10) / 10;
    for (const rings of shapes) if (rings[0].length >= 6) buildings.push({ h: top, c: kind, ...(est ? { est: 1 } : {}), rings });
  }

  const districts = [];
  for (const { p, x, z } of names.values()) {
    const ar = p.name;
    if (!ar || SKIP.has(ar) || CAMPS.test(ar) || Math.hypot(x, z) > REACH) continue;
    // OpenStreetMap's own English spelling; only a stray grave accent is made an apostrophe.
    const en = p['name:en']?.replace(/`/g, '’');
    if (districts.some((d) => d.ar === ar && Math.hypot(d.x - x, d.z - z) < 4000)) continue;
    districts.push({ ...(en ? { en } : {}), ar, x, z });
  }

  const out = { source: 'OpenStreetMap contributors, ODbL, via Protomaps', build: process.argv[2] ?? null, districts, buildings };
  const json = JSON.stringify(out);
  writeFileSync(`public/data/protomaps-${key}.json`, json);
  const count = (k) => buildings.filter((b) => b.c === k).length;
  console.log(key, districts.length, 'districts,', buildings.length, 'outlines,', estimated, 'estimated,', count('h'), 'hotels,', count('m'), 'mosques,', Math.round(json.length / 1024), 'KB');
}
