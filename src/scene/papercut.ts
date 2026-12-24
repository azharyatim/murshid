// The Papercut look (?look=papercut): colours, zoom stages and the layered-paper
// ground painter. Adapted from branch claude/hopeful-heisenberg-a1p880
// (paperPaint.ts, papercutCity.ts, PapercutScene.ts) for this prototype's own
// projection and real OpenStreetMap buildings.
//
// Ground heights are real: Copernicus DEM GLO-30, baked by scripts/bake-terrain.mjs
// into public/data/terrain-*.bin (attribution "Contains modified Copernicus data").
// Each byte is a "paper height" from HEIGHT ABOVE THE LOCAL VALLEY FLOOR, cut
// into 12 bands: 0-3 water, 4 the valley floor, 5-11 higher ground.

import { REGION_ORIGIN } from './projection';
import { RELIEF_COLOURS, RELIEF_LAND, RELIEF_WATER, reliefColour, reliefLight } from './relief';

// ---- Colours ---------------------------------------------------------------

/** The owner's colours (chosen by the owner; use exactly). */
export const PAPER_OWNER = {
  ground1: '#ECDEC4', // band 4, the valley floor (both cities sit on it)
  ground2: '#EAE6C9', // band 5
  ground3: '#E9DBA0', // band 6
  hotel: '#B7CD9B',
  shop: '#EFC086',
  home: '#F7EFE2', // also the open Mataf floor
  tower: '#60998A',
  mosque: '#E49468',
  kaabah: '#26324D',
  node: '#623C00',
};

/**
 * PLACEHOLDERS: colours the owner has not chosen, taken from the Papercut
 * build's first palette as stand-ins.
 */
export const PAPER_PLACEHOLDER = {
  higher: ['#EEC98E', '#F0B47B', '#E49469', '#DC8669', '#EECCBA'], // bands 7-11
  water: '#2F7A7C', // bands 0-3 and the map background
  greenDome: '#62A69A', // the Green Dome in Madinah
};

export const PAPER_LAYERS = 12;
export const BAND_COLOURS: string[] = [
  ...Array(4).fill(PAPER_PLACEHOLDER.water),
  PAPER_OWNER.ground1,
  PAPER_OWNER.ground2,
  PAPER_OWNER.ground3,
  ...PAPER_PLACEHOLDER.higher,
];

/** Building type (from scripts/bake-osm.mjs) to colour. */
export const PAPER_TYPE_COLOUR: Record<string, string> = {
  t: PAPER_OWNER.tower,
  h: PAPER_OWNER.hotel,
  s: PAPER_OWNER.shop,
  o: PAPER_OWNER.home,
};

// ---- Zoom stages -------------------------------------------------------------
//
// Camera distance to a city's centre, in metres. Re-derived for this scene: the
// reference used 70 km / 30 km / 2.9-1.2 km for a city about 1.5 km across;
// this prototype's real buildings cover about 1.8 km (900 m around the mosque),
// so every distance is about 1.2 times larger.
export const PAPER_STAGES = {
  midStart: 170_000, // middle ring (32 km, 62.5 m cells) starts to fade in
  midFull: 70_000,
  patchStart: 84_000, // sharper ground patch starts to fade in
  patchFull: 26_000,
  footStart: 36_000, // flat footprints start to fade in
  footFull: 11_000,
  // Owner, 20 Nov 2026: full height by the 2.4 km Masjid al-Haram view (was 3.5 to 1.45 km).
  growStart: 4_800, // buildings start rising (3% height)...
  growEnd: 2_500, // ...and reach full height
};

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---- Projection of the baked terrain (Mercator, from the Papercut branch's geo.ts) ----

const R = 6378137;
const K = Math.cos((23 * Math.PI) / 180);
const KAABAH = { lat: 21.4225, lon: 39.8262 };
const rad = (d: number) => (d * Math.PI) / 180;
const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + rad(lat) / 2));
/** The terrain files' own x (east) for a longitude, and z (south) for a latitude. */
const terrainX = (lon: number) => R * K * rad(lon - KAABAH.lon);
const terrainZ = (lat: number) => -R * K * (merc(lat) - merc(KAABAH.lat));

// This prototype's projection (src/scene/projection.ts), inverted per axis.
const M_PER_LAT = 110574;
const M_PER_LON = Math.cos((REGION_ORIGIN.lat * Math.PI) / 180) * 111320;
const lonOf = (x: number) => REGION_ORIGIN.lon + x / M_PER_LON;
const latOf = (z: number) => REGION_ORIGIN.lat - z / M_PER_LAT;

export interface TerrainGrid {
  /** Terrain-projection metres of the grid's north-west corner, and its size. */
  x: number;
  z: number;
  w: number;
  h: number;
  nx: number;
  nz: number;
  /** Latitude/longitude box of the grid (whole degrees), written by bake-terrain.mjs. */
  latlon?: { lat0: number; lat1: number; lon0: number; lon1: number };
}

/** Latitude/longitude box of the region terrain file for meta files that do not record it (the first bake, 39 to 41 E). */
export const TERRAIN_REGION_LATLON = { lat0: 21, lat1: 25, lon0: 39, lon1: 41 };

const hex = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const BANDS = BAND_COLOURS.map(hex);

function grain(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Runs `work` for rows 0..n-1, giving the screen back about every 8 ms so the app stays responsive. */
async function inSlices(n: number, work: (row: number) => void) {
  let t = performance.now();
  for (let r = 0; r < n; r++) {
    work(r);
    if (performance.now() - t > 8) {
      await new Promise<void>((done) => requestAnimationFrame(() => done()));
      t = performance.now();
    }
  }
}

/**
 * Paints layered paper for a rectangle of THIS scene's world (metres from the
 * regional origin: x east, z south), sampling a baked terrain grid that uses the
 * Papercut branch's Mercator projection. Both projections keep north up, so each
 * output column maps to one grid column and each row to one grid row.
 *
 * Each band is one flat colour. Like the reference, a thin soft shadow falls on
 * the lower right of each higher layer and a faint light edge on its upper left,
 * to read as stacked card; a little grain is added.
 */
export async function paintPaper(
  heights: Uint8Array,
  grid: TerrainGrid,
  world: { x0: number; z0: number; x1: number; z1: number },
  tw: number,
  th: number,
  shadow: number,
  fade: boolean,
): Promise<HTMLCanvasElement> {
  const col = new Float32Array(tw);
  for (let px = 0; px < tw; px++) {
    const x = world.x0 + ((px + 0.5) / tw) * (world.x1 - world.x0);
    col[px] = ((terrainX(lonOf(x)) - grid.x) / grid.w) * grid.nx - 0.5;
  }
  const row = new Float32Array(th);
  for (let py = 0; py < th; py++) {
    const z = world.z0 + ((py + 0.5) / th) * (world.z1 - world.z0);
    row[py] = ((terrainZ(latOf(z)) - grid.z) / grid.h) * grid.nz - 0.5;
  }
  const { nx, nz } = grid;
  const band = new Uint8Array(tw * th);
  await inSlices(th, (py) => {
    const v = Math.min(nz - 1.001, Math.max(0, row[py]));
    const j0 = Math.floor(v);
    const fy = v - j0;
    for (let px = 0; px < tw; px++) {
      const u = Math.min(nx - 1.001, Math.max(0, col[px]));
      const i0 = Math.floor(u);
      const fx = u - i0;
      const k = j0 * nx + i0;
      const t = (heights[k] * (1 - fx) + heights[k + 1] * fx) * (1 - fy) + (heights[k + nx] * (1 - fx) + heights[k + nx + 1] * fx) * fy;
      // Outside the baked area counts as water (the map background).
      const outside = col[px] < -0.5 || col[px] > nx - 0.5 || row[py] < -0.5 || row[py] > nz - 0.5;
      band[py * tw + px] = outside ? 0 : Math.min(PAPER_LAYERS - 1, Math.floor((t / 255) * PAPER_LAYERS));
    }
  });
  const cv = document.createElement('canvas');
  cv.width = tw;
  cv.height = th;
  const cx = cv.getContext('2d')!;
  const img = cx.createImageData(tw, th);
  const d = img.data;
  const rnd = grain(3);
  const clamp = (n: number) => (n < 0 ? 0 : n > 255 ? 255 : n);
  await inSlices(th, (py) => {
    for (let px = 0; px < tw; px++) {
      const id = py * tw + px;
      const b = band[id];
      const c = BANDS[b];
      let f = 1;
      for (let k = 1; k <= shadow; k++) {
        const xx = px - k;
        const yy = py - k;
        if (xx < 0 || yy < 0) break;
        if (band[yy * tw + xx] > b) {
          f = 1 - 0.36 * (1 - (k - 1) / shadow);
          break;
        }
      }
      const hi = (px > 0 && band[id - 1] < b) || (py > 0 && band[id - tw] < b) ? 0.32 : 0;
      const g = (rnd() - 0.5) * 5;
      d[id * 4] = clamp(c[0] * f * (1 - hi) + 255 * hi + g);
      d[id * 4 + 1] = clamp(c[1] * f * (1 - hi) + 255 * hi + g);
      d[id * 4 + 2] = clamp(c[2] * f * (1 - hi) + 255 * hi + g);
      let a = 255;
      if (fade) {
        const dd = Math.max(Math.abs(px - tw / 2) / (tw / 2), Math.abs(py - th / 2) / (th / 2));
        a = 255 * (1 - smoothstep(0.6, 0.98, dd));
      }
      d[id * 4 + 3] = a;
    }
  });
  cx.putImageData(img, 0, 0);
  return cv;
}

/** Height above the valley floor (m) where each paper band starts (from scripts/bake-terrain.mjs). */
const RELIEF_EDGES = [0, 120, 200, 300, 420, 560, 740, 980];
const BAND_RGB = BAND_COLOURS.map(hex);

/** Two passes of a box blur of radius r (running sums, so its cost does not grow with r). */
function blur(src: Float32Array, w: number, h: number, r: number) {
  let a = src;
  for (let pass = 0; pass < 2; pass++) {
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    for (let j = 0; j < h; j++) {
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += a[j * w + Math.min(w - 1, Math.max(0, i))];
      for (let i = 0; i < w; i++) {
        tmp[j * w + i] = sum / (2 * r + 1);
        sum += a[j * w + Math.min(w - 1, i + r + 1)] - a[j * w + Math.max(0, i - r)];
      }
    }
    for (let i = 0; i < w; i++) {
      let sum = 0;
      for (let j = -r; j <= r; j++) sum += tmp[Math.min(h - 1, Math.max(0, j)) * w + i];
      for (let j = 0; j < h; j++) {
        out[j * w + i] = sum / (2 * r + 1);
        sum += tmp[Math.min(h - 1, j + r + 1) * w + i] - tmp[Math.max(0, j - r) * w + i];
      }
    }
    a = out;
  }
  return a;
}

/** Turns a stored paper height (0..255) back into metres above the valley floor; -1 for water. */
export function reliefOf(t255: number) {
  const v = (t255 / 255) * PAPER_LAYERS;
  const b = Math.floor(v);
  if (b < 4) return -1;
  const i = Math.min(RELIEF_EDGES.length - 1, b - 4);
  const lo = RELIEF_EDGES[i];
  const hi = RELIEF_EDGES[i + 1] ?? lo + 400;
  const u = Math.min(1, (v - b) / 0.98);
  return lo + u * (hi - lo);
}

/**
 * The smooth look (owner, 10 Dec 2026: "change the entire map from paper cut to the smooth one").
 * Same real heights as the paper map, but instead of flat stacked layers each pixel gets a colour
 * that runs smoothly through the paper palette by height, and hill shading lit from the north-west
 * (the direction of the paper's own card shadows). Flat ground keeps its exact colour.
 */
export async function paintSmooth(
  R: Float32Array,
  grid: TerrainGrid,
  world: { x0: number; z0: number; x1: number; z1: number },
  tw: number,
  th: number,
  fade: boolean,
  shadeBlur: number,
  shaded = true,
): Promise<HTMLCanvasElement> {
  const col = new Float32Array(tw);
  for (let px = 0; px < tw; px++) {
    const x = world.x0 + ((px + 0.5) / tw) * (world.x1 - world.x0);
    col[px] = ((terrainX(lonOf(x)) - grid.x) / grid.w) * grid.nx - 0.5;
  }
  const row = new Float32Array(th);
  for (let py = 0; py < th; py++) {
    const z = world.z0 + ((py + 0.5) / th) * (world.z1 - world.z0);
    row[py] = ((terrainZ(latOf(z)) - grid.z) / grid.h) * grid.nz - 0.5;
  }
  const { nx, nz } = grid;
  // Shading per stored cell (central differences), then interpolated per pixel: smooth, no facets.
  const cellW = grid.w / nx, cellH = grid.h / nz;
  const shade = shaded ? shadeOf(R, nx, nz, cellW, cellH, shadeBlur) : null;
  const cv = document.createElement('canvas');
  cv.width = tw;
  cv.height = th;
  const cx = cv.getContext('2d')!;
  const img = cx.createImageData(tw, th);
  const d = img.data;
  const rnd = grain(3);
  const clamp = (n: number) => (n < 0 ? 0 : n > 255 ? 255 : n);
  const water = BAND_RGB[0];
  await inSlices(th, (py) => {
    const v = Math.min(nz - 1.001, Math.max(0, row[py]));
    const j0 = Math.floor(v);
    const fy = v - j0;
    for (let px = 0; px < tw; px++) {
      const id = py * tw + px;
      const outside = col[px] < -0.5 || col[px] > nx - 0.5 || row[py] < -0.5 || row[py] > nz - 0.5;
      const u = Math.min(nx - 1.001, Math.max(0, col[px]));
      const i0 = Math.floor(u);
      const fx = u - i0;
      const k = j0 * nx + i0;
      const bil = (a: Float32Array) => (a[k] * (1 - fx) + a[k + 1] * fx) * (1 - fy) + (a[k + nx] * (1 - fx) + a[k + nx + 1] * fx) * fy;
      const wet = R[k] < 0 || R[k + 1] < 0 || R[k + nx] < 0 || R[k + nx + 1] < 0;
      let r: number, g: number, b: number;
      if (outside || (wet && bil(R) < 0)) {
        [r, g, b] = water;
      } else {
        const rel = Math.max(0, bil(R));
        let i = 0;
        while (i < RELIEF_EDGES.length - 1 && rel >= RELIEF_EDGES[i + 1]) i++;
        const lo = RELIEF_EDGES[i], hi = RELIEF_EDGES[i + 1] ?? lo + 400;
        const f = Math.min(1, (rel - lo) / (hi - lo));
        const c0 = BAND_RGB[Math.min(BAND_RGB.length - 1, 4 + i)], c1 = BAND_RGB[Math.min(BAND_RGB.length - 1, 5 + i)];
        const sh = shade ? bil(shade) : 1;
        r = (c0[0] + (c1[0] - c0[0]) * f) * sh;
        g = (c0[1] + (c1[1] - c0[1]) * f) * sh;
        b = (c0[2] + (c1[2] - c0[2]) * f) * sh;
      }
      const gr = (rnd() - 0.5) * 3;
      d[id * 4] = clamp(r + gr);
      d[id * 4 + 1] = clamp(g + gr);
      d[id * 4 + 2] = clamp(b + gr);
      let a = 255;
      if (fade) {
        const dd = Math.max(Math.abs(px - tw / 2) / (tw / 2), Math.abs(py - th / 2) / (th / 2));
        a = 255 * (1 - smoothstep(0.6, 0.98, dd));
      }
      d[id * 4 + 3] = a;
    }
  });
  cx.putImageData(img, 0, 0);
  return cv;
}

/** This scene's world rectangle for a latitude/longitude box. */
export function worldRect(box: { lat0: number; lat1: number; lon0: number; lon1: number }) {
  return {
    x0: (box.lon0 - REGION_ORIGIN.lon) * M_PER_LON,
    x1: (box.lon1 - REGION_ORIGIN.lon) * M_PER_LON,
    z0: -(box.lat1 - REGION_ORIGIN.lat) * M_PER_LAT,
    z1: -(box.lat0 - REGION_ORIGIN.lat) * M_PER_LAT,
  };
}

/**
 * Loads a baked terrain file. The heights are stored as an 8-bit greyscale PNG
 * (see scripts/terrain-to-png.mjs) because preview pages cannot serve .bin
 * files; decoded with no colour conversion so every byte comes back exactly.
 */
export async function loadTerrain(url: string): Promise<Uint8Array> {
  const blob = await fetch(url).then((r) => {
    if (!r.ok) throw new Error(`could not load ${url}: ${r.status}`);
    return r.blob();
  });
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const { width: w, height: h } = bmp;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true })!;
  cx.drawImage(bmp, 0, 0);
  bmp.close();
  const rgba = cx.getImageData(0, 0, w, h).data;
  cv.width = cv.height = 1; // free the decoded image
  const out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = rgba[i * 4];
  return out;
}

/** Metres above the valley floor for every cell of a paper-height file (-1 for water). */
export function reliefFromPaper(heights: Uint8Array) {
  const R = new Float32Array(heights.length);
  for (let k = 0; k < R.length; k++) R[k] = reliefOf(heights[k]);
  return R;
}

/**
 * Loads one of the finer smooth-look files (scripts/bake-smooth.mjs): heights above the
 * valley floor in 1/scale metres, red = high byte, green = low byte.
 */
export async function loadRelief(url: string, scale: number): Promise<Float32Array> {
  const blob = await fetch(url).then((r) => {
    if (!r.ok) throw new Error(`could not load ${url}: ${r.status}`);
    return r.blob();
  });
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const { width: w, height: h } = bmp;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true })!;
  cx.drawImage(bmp, 0, 0);
  bmp.close();
  const rgba = cx.getImageData(0, 0, w, h).data;
  cv.width = cv.height = 1;
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = (rgba[i * 4] * 256 + rgba[i * 4 + 1]) / scale;
  return out;
}

/**
 * Hill shading per stored cell, lit from the north-west (the direction of the paper's own card
 * shadows): 1 on flat ground, brighter on slopes facing the light, darker facing away.
 */
export function shadeOf(R: Float32Array, nx: number, nz: number, cellW: number, cellH: number, smooth: number) {
  const L = [-1, 1.3, -1];
  const ll = Math.hypot(...L);
  const Ly = L[1] / ll;
  // Heights from the paper map's one-byte files come in steps of about 6 m, which would show
  // as ripples in the shading, so those are smoothed a little; the finer files need none.
  const S = smooth > 0 ? blur(R.map((v) => Math.max(0, v)), nx, nz, smooth) : R.map((v) => Math.max(0, v));
  const shade = new Float32Array(nx * nz);
  const EXAG = 1.6; // slopes read a little stronger than life, as on a printed relief map
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const at = (ii: number, jj: number) => S[Math.min(nz - 1, Math.max(0, jj)) * nx + Math.min(nx - 1, Math.max(0, ii))];
      const dx = ((at(i + 1, j) - at(i - 1, j)) / (2 * cellW)) * EXAG;
      const dz = ((at(i, j + 1) - at(i, j - 1)) / (2 * cellH)) * EXAG;
      // Normal of the surface y = h(x, z) is (-dx, 1, -dz).
      const n = Math.hypot(dx, 1, dz);
      const lit = ((-dx * L[0]) / ll + Ly - (dz * L[2]) / ll) / n;
      shade[j * nx + i] = Math.min(1.18, Math.max(0.64, 1 + 1.25 * (lit - Ly)));
    }
  }
  return shade;
}

/**
 * Heights (for the contour lines) and hill shading for a ground image, as pairs (owner, 11 Dec 2026:
 * contour lines when zoomed out, the smooth look when zoomed in). Resampled onto a w x h grid lined
 * up with the ground image (row 0 is the south edge, as a texture is read). The heights are lightly
 * smoothed so the lines run cleanly; water and the valley floor are 0. The shading is applied in
 * the shader, so it can be softened when the contour lines show.
 */
export function contourData(
  R: Float32Array,
  grid: TerrainGrid,
  world: { x0: number; z0: number; x1: number; z1: number },
  w: number,
  h: number,
  smooth: number,
  shadeSmooth: number,
): Float32Array {
  const { nx, nz } = grid;
  const S = blur(R.map((v) => Math.max(0, v)), nx, nz, smooth);
  const shade = shadeOf(R, nx, nz, grid.w / nx, grid.h / nz, shadeSmooth);
  const out = new Float32Array(w * h * 2);
  for (let py = 0; py < h; py++) {
    const z = world.z1 - ((py + 0.5) / h) * (world.z1 - world.z0);
    const v = Math.min(nz - 1.001, Math.max(0, ((terrainZ(latOf(z)) - grid.z) / grid.h) * nz - 0.5));
    const j0 = Math.floor(v), fy = v - j0;
    for (let px = 0; px < w; px++) {
      const x = world.x0 + ((px + 0.5) / w) * (world.x1 - world.x0);
      const u = Math.min(nx - 1.001, Math.max(0, ((terrainX(lonOf(x)) - grid.x) / grid.w) * nx - 0.5));
      const i0 = Math.floor(u), fx = u - i0, k = j0 * nx + i0;
      const bil = (a: Float32Array) => (a[k] * (1 - fx) + a[k + 1] * fx) * (1 - fy) + (a[k + nx] * (1 - fx) + a[k + nx + 1] * fx) * fy;
      out[(py * w + px) * 2] = bil(S);
      // Water is marked with a shading of -1, so the contour look can leave the sea its colour.
      const wet = R[k] < 0 && R[k + 1] < 0 && R[k + nx] < 0 && R[k + nx + 1] < 0;
      out[(py * w + px) * 2 + 1] = wet ? -1 : R[k] < 0 || R[k + 1] < 0 || R[k + nx] < 0 || R[k + nx + 1] < 0 ? 0 : bil(shade);
    }
  }
  return out;
}

/** Road map data from scripts/bake-roads.mjs: flat [x, z, x, z, ...] lines in scene metres. */
export interface RoadMapData {
  roads: Record<'m' | 'p' | 's' | 'r' | 'v' | 'w', number[][]>;
  areas: Record<'water' | 'green' | 'farm' | 'cemetery', number[][]>;
}

/**
 * Road map colours (owner, 11 Dec 2026: "swap the smooth map with a road map"). PLACEHOLDER
 * choices in Murshid's paper palette, for the owner to adjust: the valley-floor paper, white
 * streets with a warm edge, main roads in light gold, parks and farms in sage, water in the
 * map's own teal.
 */
export const ROAD_MAP = {
  paper: PAPER_OWNER.ground1,
  areas: { farm: '#DCDDB2', green: '#CCD8A6', cemetery: '#E2D8C2', water: '#9CC4C2' },
  edge: '#D2BF9C',
  // Class: [width in metres, least width in image pixels, fill]
  roads: {
    v: [4, 0.6, '#FBF6EC'],
    w: [5, 0.8, '#F6EFE2'],
    r: [6, 0.9, '#FFFDF8'],
    s: [10, 1.4, '#FFFDF8'],
    p: [13, 1.8, '#FBE6B4'],
    m: [18, 2.2, '#F3C886'],
  } as Record<string, [number, number, string]>,
};

/** Paints the road map for a square of the scene, with an edge fade like the ground patches. */
export async function paintRoadMap(
  data: RoadMapData,
  world: { x0: number; z0: number; x1: number; z1: number },
  tw: number,
  th: number,
  withRoads = true,
): Promise<HTMLCanvasElement> {
  const cv = document.createElement('canvas');
  cv.width = tw;
  cv.height = th;
  const cx = cv.getContext('2d')!;
  const sx = tw / (world.x1 - world.x0), sz = th / (world.z1 - world.z0);
  const mpp = 1 / sx; // metres per image pixel
  const path = (pts: number[], close: boolean) => {
    cx.moveTo((pts[0] - world.x0) * sx, (pts[1] - world.z0) * sz);
    for (let i = 2; i < pts.length; i += 2) cx.lineTo((pts[i] - world.x0) * sx, (pts[i + 1] - world.z0) * sz);
    if (close) cx.closePath();
  };
  cx.fillStyle = ROAD_MAP.paper;
  cx.fillRect(0, 0, tw, th);
  for (const kind of ['farm', 'green', 'cemetery', 'water'] as const) {
    cx.beginPath();
    for (const a of data.areas[kind]) path(a, true);
    cx.fillStyle = ROAD_MAP.areas[kind];
    cx.fill('evenodd');
  }
  await new Promise((r) => setTimeout(r, 0));
  cx.lineCap = 'round';
  cx.lineJoin = 'round';
  const order = ['v', 'w', 'r', 's', 'p', 'm'] as const;
  // Edges first, then the fills on top, so crossings join cleanly.
  // The streets themselves are normally drawn as sharp lines over this picture (src/scene/roads.ts).
  for (const pass of withRoads ? (['edge', 'fill'] as const) : []) {
    for (const cls of order) {
      const [metres, least, fill] = ROAD_MAP.roads[cls];
      const w = Math.max(least, metres / mpp);
      cx.beginPath();
      for (const l of data.roads[cls]) path(l, false);
      if (pass === 'edge') {
        cx.strokeStyle = ROAD_MAP.edge;
        cx.lineWidth = w + Math.max(1, 2 / mpp);
      } else {
        cx.strokeStyle = fill;
        cx.lineWidth = w;
      }
      cx.stroke();
    }
    await new Promise((r) => setTimeout(r, 0));
  }
  // Fade the square's edges into the layer below, as the ground patches do.
  const img = cx.getImageData(0, 0, tw, th);
  const d = img.data;
  await inSlices(th, (py) => {
    for (let px = 0; px < tw; px++) {
      const dd = Math.max(Math.abs(px - tw / 2) / (tw / 2), Math.abs(py - th / 2) / (th / 2));
      d[(py * tw + px) * 4 + 3] = 255 * (1 - smoothstep(0.6, 0.98, dd));
    }
  });
  cx.putImageData(img, 0, 0);
  return cv;
}

/**
 * The shaded terrain map's ground (src/scene/relief.ts): pale land, parks and water if `areas` is
 * given, then hill shading worked out from the real heights. `border` is the share of the image,
 * from each edge inwards, over which it fades out.
 */
export async function paintRelief(
  R: Float32Array,
  grid: TerrainGrid,
  world: { x0: number; z0: number; x1: number; z1: number },
  tw: number,
  th: number,
  opts: { areas?: RoadMapData['areas']; border: number; exaggerate: number; smooth: number },
): Promise<HTMLCanvasElement> {
  const { nx, nz } = grid;
  let S = R;
  if (opts.smooth > 0) {
    // The wide map's one-byte heights come in steps of about 6 m, which would show as ripples on
    // flat ground. So plains are smoothed, while hills (where the steps do not show) stay sharp.
    const dry = R.map((v) => Math.max(0, v));
    S = blur(dry, nx, nz, opts.smooth);
    const rough = blur(S.map((v, k) => Math.abs(v - dry[k])), nx, nz, 1);
    for (let k = 0; k < S.length; k++) S[k] += (dry[k] - S[k]) * smoothstep(2, 7, rough[k]);
  }
  const light = reliefLight(S, nx, nz, grid.w / nx, grid.h / nz, opts.exaggerate);
  const cv = document.createElement('canvas');
  cv.width = tw;
  cv.height = th;
  const cx = cv.getContext('2d', { willReadFrequently: true })!;
  cx.fillStyle = RELIEF_COLOURS.land;
  cx.fillRect(0, 0, tw, th);
  const sx = tw / (world.x1 - world.x0), sz = th / (world.z1 - world.z0);
  const kinds = { farm: RELIEF_COLOURS.farm, green: RELIEF_COLOURS.park, cemetery: RELIEF_COLOURS.cemetery, water: RELIEF_COLOURS.water };
  if (opts.areas) {
    for (const kind of ['farm', 'green', 'cemetery', 'water'] as const) {
      cx.beginPath();
      for (const a of opts.areas[kind]) {
        for (let i = 0; i < a.length; i += 2) cx[i ? 'lineTo' : 'moveTo']((a[i] - world.x0) * sx, (a[i + 1] - world.z0) * sz);
        cx.closePath();
      }
      cx.fillStyle = kinds[kind];
      cx.fill('evenodd');
    }
  }
  const col = new Float32Array(tw);
  for (let i = 0; i < tw; i++) col[i] = ((terrainX(lonOf(world.x0 + (i + 0.5) / sx)) - grid.x) / grid.w) * nx - 0.5;
  const img = cx.getImageData(0, 0, tw, th);
  const d = img.data;
  const base: [number, number, number] = [0, 0, 0];
  await inSlices(th, (py) => {
    const v = Math.min(nz - 1.001, Math.max(0, ((terrainZ(latOf(world.z0 + (py + 0.5) / sz)) - grid.z) / grid.h) * nz - 0.5));
    const j0 = Math.floor(v), fy = v - j0;
    const ey = Math.min(py + 0.5, th - py - 0.5) / th;
    for (let i = 0; i < tw; i++) {
      const u = Math.min(nx - 1.001, Math.max(0, col[i]));
      const i0 = Math.floor(u), fx = u - i0, k = j0 * nx + i0;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      const o = (py * tw + i) * 4;
      // Share of this pixel that is sea (stored as -1), so the coast is a soft line, not steps.
      const sea = (R[k] < 0 ? w00 : 0) + (R[k + 1] < 0 ? w10 : 0) + (R[k + nx] < 0 ? w01 : 0) + (R[k + nx + 1] < 0 ? w11 : 0);
      base[0] = d[o];
      base[1] = d[o + 1];
      base[2] = d[o + 2];
      const c = reliefColour(
        base,
        S[k] * w00 + S[k + 1] * w10 + S[k + nx] * w01 + S[k + nx + 1] * w11,
        light[k] * w00 + light[k + 1] * w10 + light[k + nx] * w01 + light[k + nx + 1] * w11,
      );
      const wet = smoothstep(0.3, 0.7, sea);
      for (let n = 0; n < 3; n++) d[o + n] = c[n] + (RELIEF_WATER[n] - c[n]) * wet;
      const edge = Math.min(ey, Math.min(i + 0.5, tw - i - 0.5) / tw);
      if (edge < opts.border) d[o + 3] = 255 * smoothstep(0.01, opts.border, edge);
    }
  });
  cx.putImageData(img, 0, 0);
  return cv;
}

/** Colours of a 3D mountain's points on the shaded terrain map, matching the ground around it. */
export function reliefVertexColours(mapR: Float32Array, nx: number, nz: number, cell: number): Uint8Array {
  const light = reliefLight(mapR, nx, nz, cell, cell, RELIEF_EXAGGERATE.city);
  const out = new Uint8Array(nx * nz * 3);
  for (let k = 0; k < nx * nz; k++) out.set(reliefColour(RELIEF_LAND, mapR[k], light[k]), k * 3);
  return out;
}

/** How much steeper than life the shading treats slopes: more on the coarse wide map, whose cells flatten them. */
export const RELIEF_EXAGGERATE = { city: 1.6, region: 3.2 };
