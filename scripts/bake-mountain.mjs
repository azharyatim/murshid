// Bakes a sharp height patch around one mountain, for the 3D mountain trial
// (owner, 10 Dec 2026: "try both" stacked paper terraces and smooth slopes, on Jabal Uhud first).
//
//   node scripts/bake-mountain.mjs uhud
//
// Source: Copernicus DEM GLO-30 (the same data as the paper map; "Contains modified
// Copernicus data"). Needs copernicus-dem-30m.s3.amazonaws.com the first time; tiles are
// cached in data/raw/copernicus (gitignored).
//
// Unlike bake-terrain.mjs this works directly in the app's own projection (src/scene/projection.ts),
// so the app can lay the grid straight onto the map. Each cell stores the height ABOVE THE
// LOCAL VALLEY FLOOR in quarter metres, as two bytes (red = high, green = low) of an RGB PNG.
// The valley floor here is estimated inside the patch only: the lowest ground within floorR
// metres, smoothed. Real heights, no exaggeration.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fromFile } from 'geotiff';

const MOUNTAINS = {
  // Jabal Uhud: the ridge runs roughly east-west, north of Madinah. Summit: OSM node/3626556473.
  uhud: { lat: 24.522, lon: 39.625, halfX: 7000, halfZ: 4000, cell: 20, floorR: 2500 },
  // Jabal al-Nur (Cave of Hira), north-east of the Haram. Position as in src/data/places.ts.
  nur: { lat: 21.4578, lon: 39.8597, halfX: 2500, halfZ: 2500, cell: 20, floorR: 1500 },
  // Jabal Thawr, south of the Haram.
  thawr: { lat: 21.377, lon: 39.8499, halfX: 2500, halfZ: 2500, cell: 20, floorR: 1500 },
  // Jabal al-Rahmah, a small hill on the plain of Arafah.
  rahmah: { lat: 21.3548, lon: 39.9841, halfX: 1000, halfZ: 1000, cell: 10, floorR: 500 },
};
const SCALE = 4; // stored units per metre (quarter metres, 16 bits: up to 16 km)

// --- this app's projection (keep in step with src/scene/projection.ts) ---
const ORIGIN = { lat: 22.95, lon: 39.72 };
const M_PER_LAT = 110574;
const M_PER_LON = Math.cos((ORIGIN.lat * Math.PI) / 180) * 111320;
const toXZ = (lat, lon) => [(lon - ORIGIN.lon) * M_PER_LON, -(lat - ORIGIN.lat) * M_PER_LAT];
const toLL = (x, z) => ({ lat: ORIGIN.lat - z / M_PER_LAT, lon: ORIGIN.lon + x / M_PER_LON });

const name = process.argv[2];
const m = MOUNTAINS[name];
if (!m) throw new Error(`usage: node scripts/bake-mountain.mjs ${Object.keys(MOUNTAINS).join('|')}`);

const tiles = {};
async function tile(lat, lon) {
  const key = `${lat},${lon}`;
  if (key in tiles) return tiles[key];
  const t = `Copernicus_DSM_COG_10_N${String(lat).padStart(2, '0')}_00_E${String(lon).padStart(3, '0')}_00_DEM`;
  const file = `data/raw/copernicus/${t}.tif`;
  if (!existsSync(file)) {
    mkdirSync('data/raw/copernicus', { recursive: true });
    execFileSync('curl', ['-sS', '--fail', '-m', '600', '-o', file, `https://copernicus-dem-30m.s3.amazonaws.com/${t}/${t}.tif`], { stdio: 'inherit' });
  }
  const img = await (await fromFile(file)).getImage();
  tiles[key] = { data: await img.readRasters({ interleave: true }), w: img.getWidth(), h: img.getHeight() };
  return tiles[key];
}
async function elev(lat, lon) {
  const tl = Math.floor(lat), tn = Math.floor(lon);
  const t = await tile(tl, tn);
  const fx = Math.min(t.w - 1.001, Math.max(0, (lon - tn) * t.w - 0.5));
  const fy = Math.min(t.h - 1.001, Math.max(0, (tl + 1 - lat) * t.h - 0.5));
  const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0, d = t.data;
  const a = d[y0 * t.w + x0], b = d[y0 * t.w + x0 + 1], c = d[(y0 + 1) * t.w + x0], e = d[(y0 + 1) * t.w + x0 + 1];
  return (a * (1 - ax) + b * ax) * (1 - ay) + (c * (1 - ax) + e * ax) * ay;
}

function minFilter(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let v = Infinity;
    for (let k = Math.max(0, i - r); k <= Math.min(w - 1, i + r); k++) v = Math.min(v, src[j * w + k]);
    tmp[j * w + i] = v;
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let v = Infinity;
    for (let k = Math.max(0, j - r); k <= Math.min(h - 1, j + r); k++) v = Math.min(v, tmp[k * w + i]);
    out[j * w + i] = v;
  }
  return out;
}
function boxBlur(src, w, h, r, passes) {
  let a = src;
  for (let p = 0; p < passes; p++) {
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      let s = 0, n = 0;
      for (let k = Math.max(0, i - r); k <= Math.min(w - 1, i + r); k++) { s += a[j * w + k]; n++; }
      tmp[j * w + i] = s / n;
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      let s = 0, n = 0;
      for (let k = Math.max(0, j - r); k <= Math.min(h - 1, j + r); k++) { s += tmp[k * w + i]; n++; }
      out[j * w + i] = s / n;
    }
    a = out;
  }
  return a;
}

const [cx, cz] = toXZ(m.lat, m.lon);
const nx = Math.round((m.halfX * 2) / m.cell), nz = Math.round((m.halfZ * 2) / m.cell);
const H = new Float32Array(nx * nz);
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
  const p = toLL(cx - m.halfX + (i + 0.5) * m.cell, cz - m.halfZ + (j + 0.5) * m.cell);
  H[j * nx + i] = await elev(p.lat, p.lon);
}
// The surface model includes buildings: take the lowest height within about 20 m, then
// smooth only one cell, so the ridges stay crisp (owner, 10 Dec 2026: the smooth look was blurry).
const ground = boxBlur(minFilter(H, nx, nz, Math.max(1, Math.round(20 / m.cell))), nx, nz, 1, 1);
// Valley floor: lowest ground within floorR, smoothed.
const floor = boxBlur(minFilter(ground, nx, nz, Math.round(m.floorR / m.cell)), nx, nz, Math.round(m.floorR / 2 / m.cell), 2);
// The map's own valley floor, worked out exactly as scripts/bake-smooth.mjs does for the ground
// (lowest ground within about 6 km on a 200 m grid, smoothed over 3 km). The mountain is coloured
// and shaded from heights above this floor, so it matches the ground around it and its edges vanish.
const BC = 200, margin = 8000;
const bnx = Math.round((m.halfX * 2 + margin * 2) / BC), bnz = Math.round((m.halfZ * 2 + margin * 2) / BC);
const B = new Float32Array(bnx * bnz);
for (let j = 0; j < bnz; j++) for (let i = 0; i < bnx; i++) {
  const p = toLL(cx - m.halfX - margin + (i + 0.5) * BC, cz - m.halfZ - margin + (j + 0.5) * BC);
  B[j * bnx + i] = await elev(p.lat, p.lon);
}
const base = boxBlur(minFilter(B, bnx, bnz, Math.round(6000 / BC)), bnx, bnz, Math.round(3000 / BC), 2);
const baseAt = (x, z) => {
  const fx = Math.min(bnx - 1.001, Math.max(0, (x - (cx - m.halfX - margin)) / BC - 0.5));
  const fy = Math.min(bnz - 1.001, Math.max(0, (z - (cz - m.halfZ - margin)) / BC - 0.5));
  const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
  const g = (i, j) => base[j * bnx + i];
  return (g(x0, y0) * (1 - ax) + g(x0 + 1, y0) * ax) * (1 - ay) + (g(x0, y0 + 1) * (1 - ax) + g(x0 + 1, y0 + 1) * ax) * ay;
};

const out = new Uint16Array(nx * nz), outMap = new Uint16Array(nx * nz);
let peak = 0;
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
  const k = j * nx + i;
  const r = Math.max(0, ground[k] - floor[k]);
  peak = Math.max(peak, r);
  out[k] = Math.min(65535, Math.round(r * SCALE));
  const rm = Math.max(0, ground[k] - baseAt(cx - m.halfX + (i + 0.5) * m.cell, cz - m.halfZ + (j + 0.5) * m.cell));
  outMap[k] = Math.min(65535, Math.round(rm * SCALE));
}

// 16-bit heights packed into an 8-bit RGB PNG (same packing as scripts/bake-smooth.mjs).
const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc32 = (buf) => {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
function png(values) {
  const raw = Buffer.alloc((nx * 3 + 1) * nz);
  for (let j = 0; j < nz; j++) {
    const row = j * (nx * 3 + 1);
    raw[row] = 0;
    for (let i = 0; i < nx; i++) {
      const v = values[j * nx + i];
      raw[row + 1 + i * 3] = v >> 8;
      raw[row + 2 + i * 3] = v & 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(nx, 0);
  ihdr.writeUInt32BE(nz, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
mkdirSync('public/data', { recursive: true });
const png1 = png(out);
writeFileSync(`public/data/mountain-${name}.png`, png1);
// Heights above the map's own valley floor, for colour, shading and contour lines.
writeFileSync(`public/data/mountain-${name}-map.png`, png(outMap));

const metaFile = 'public/data/mountains.json';
const meta = existsSync(metaFile) ? JSON.parse(readFileSync(metaFile, 'utf8')) : {};
meta.source = 'Copernicus DEM GLO-30 (ESA / DLR / Airbus). Contains modified Copernicus data.';
meta[name] = { x: cx, z: cz, halfX: m.halfX, halfZ: m.halfZ, nx, nz, metresScale: SCALE, peakRelief: Math.round(peak), baked: new Date().toISOString() };
writeFileSync(metaFile, JSON.stringify(meta, null, 1));
console.log(name, nx, 'x', nz, 'cells; highest point', Math.round(peak), 'm above the valley floor;', png1.length, 'bytes');
