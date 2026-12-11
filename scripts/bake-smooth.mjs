// Bakes finer ground heights around Makkah and Madinah for the smooth look
// (owner, 10 Dec 2026: the whole map in the smooth look, but not blurry).
//
//   node scripts/bake-smooth.mjs
//
// The paper map's files (bake-terrain.mjs) store a one-byte "paper height", in steps of
// about 6 m, which is fine for flat paper layers but shows as ripples, or blur once
// smoothed, in hill shading. These files store the height above the local valley floor
// in quarter metres, as two bytes (red = high byte, green = low byte) of an RGB PNG.
//
// Same source (Copernicus DEM GLO-30, "Contains modified Copernicus data"), same
// projection as bake-terrain.mjs (Mercator around the Kaabah), same patch centres and
// sizes, so the app lays them exactly where the paper patches went. The middle ring is
// baked at twice the paper map's detail (31 m cells instead of 62.5 m).
// Tiles are cached in data/raw/copernicus (gitignored).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fromFile } from 'geotiff';

// --- projection (same as bake-terrain.mjs and src/scene/papercut.ts) ---
const R = 6378137, K = Math.cos((23 * Math.PI) / 180), rad = (d) => (d * Math.PI) / 180;
const KAABAH = { lat: 21.4225, lon: 39.8262 };
const NABAWI = { lat: 24.4672, lon: 39.6111 };
const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + rad(lat) / 2));
const unmerc = (y) => ((2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180) / Math.PI;
const project = (lat, lon) => [R * K * rad(lon - KAABAH.lon), -R * K * (merc(lat) - merc(KAABAH.lat))];
const unproject = (x, z) => ({ lat: unmerc(-z / (R * K) + merc(KAABAH.lat)), lon: KAABAH.lon + ((x / (R * K)) * 180) / Math.PI });

const SCALE = 4; // stored units per metre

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

function png(name, rel, n) {
  const raw = Buffer.alloc((n * 3 + 1) * n);
  for (let j = 0; j < n; j++) {
    raw[j * (n * 3 + 1)] = 0;
    for (let i = 0; i < n; i++) {
      const v = Math.min(65535, Math.max(0, Math.round(rel[j * n + i] * SCALE)));
      const o = j * (n * 3 + 1) + 1 + i * 3;
      raw[o] = v >> 8;
      raw[o + 1] = v & 255;
      raw[o + 2] = 0;
    }
  }
  const CRC = new Int32Array(256).map((_, k) => {
    let c = k;
    for (let b = 0; b < 8; b++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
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
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(n, 0);
  ihdr.writeUInt32BE(n, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB
  const out = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
  writeFileSync(`public/data/smooth-${name}.png`, out);
  return out.length;
}

/** One square patch: real ground heights above a local valley floor. */
async function patch(name, c, half, n) {
  const [cx, cz] = project(c.lat, c.lon);
  const cell = (half * 2) / n;
  // Valley floor: sampled more coarsely (200 m) over the patch plus 8 km around it, then the
  // lowest ground within about 6 km, smoothed (as bake-terrain.mjs does on the region map).
  const BC = 200, margin = 8000, bn = Math.round((half * 2 + margin * 2) / BC);
  const B = new Float32Array(bn * bn);
  for (let j = 0; j < bn; j++) for (let i = 0; i < bn; i++) {
    const p = unproject(cx - half - margin + (i + 0.5) * BC, cz - half - margin + (j + 0.5) * BC);
    B[j * bn + i] = await elev(p.lat, p.lon);
  }
  const base = boxBlur(minFilter(B, bn, bn, Math.round(6000 / BC)), bn, bn, Math.round(3000 / BC), 2);
  const baseAt = (x, z) => {
    const fx = Math.min(bn - 1.001, Math.max(0, (x - (cx - half - margin)) / BC - 0.5));
    const fy = Math.min(bn - 1.001, Math.max(0, (z - (cz - half - margin)) / BC - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
    const g = (i, j) => base[j * bn + i];
    return (g(x0, y0) * (1 - ax) + g(x0 + 1, y0) * ax) * (1 - ay) + (g(x0, y0 + 1) * (1 - ax) + g(x0 + 1, y0 + 1) * ax) * ay;
  };
  const H = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const p = unproject(cx - half + (i + 0.5) * cell, cz - half + (j + 0.5) * cell);
    H[j * n + i] = await elev(p.lat, p.lon);
  }
  // The surface model includes buildings: lowest height of each cell and its neighbours,
  // with no further smoothing, so ridges and gullies stay as sharp as the 30 m data allows
  // (owner, 11 Dec 2026: "can the smooth version be sharper?"; this was 60 m plus a blur).
  const G = minFilter(H, n, n, 1);
  const rel = new Float32Array(n * n);
  let max = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const r = Math.max(0, G[j * n + i] - baseAt(cx - half + (i + 0.5) * cell, cz - half + (j + 0.5) * cell));
    rel[j * n + i] = r;
    max = Math.max(max, r);
  }
  const bytes = png(name, rel, n);
  console.log(name, n, 'x', n, `${cell.toFixed(1)} m cells, highest ${Math.round(max)} m above the valley floor,`, bytes, 'bytes');
  return { x: cx, z: cz, half, n, metresScale: SCALE };
}

mkdirSync('public/data', { recursive: true });
const meta = {
  source: 'Copernicus DEM GLO-30 (ESA / DLR / Airbus). Contains modified Copernicus data.',
  baked: new Date().toISOString(),
  makkah: await patch('makkah', KAABAH, 4000, 320),
  madinah: await patch('madinah', NABAWI, 4000, 320),
  makkahMid: await patch('makkah-mid', KAABAH, 16000, 1024),
  madinahMid: await patch('madinah-mid', NABAWI, 16000, 1024),
};
writeFileSync('public/data/smooth-meta.json', JSON.stringify(meta, null, 1));
console.log('done');
