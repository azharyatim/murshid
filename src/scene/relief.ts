// The shaded terrain map (owner, 24 Dec 2026: "a separate version using this type of map", with a
// reference screenshot): pale land, soft grey-green hill shading, muted blue sea, tan main roads,
// white streets and dark names with a pale outline. A separate version: the normal map is unchanged.
//
// Turned on with ?map=relief, or for a whole build with VITE_MAP_STYLE=relief (its preview page).
//
// Real: the hills (Copernicus heights, the same files as the normal map), roads, sea and town
// names (OpenStreetMap). The sage tint marks HIGHER GROUND; it does not mean trees or plants.
import { smoothstep } from './papercut';

export const RELIEF = (new URLSearchParams(window.location.search).get('map') ?? import.meta.env.VITE_MAP_STYLE) === 'relief';

/** Land, sea and road colours are sampled from the owner's reference image. */
export const RELIEF_COLOURS = {
  land: '#E7E9E3',
  water: '#B9CCD3',
  high: '#C0D0B3', // sage tint of higher ground
  park: '#CDDDBF',
  farm: '#D9E1CB',
  cemetery: '#DDE0D5',
  shadow: '#76837F',
  light: '#FBFCF8',
};

/** Streets: [width in metres, least width in screen pixels, fill], as ROAD_MAP.roads. */
export const RELIEF_ROADS: Record<string, [number, number, string]> = {
  v: [4, 0.6, '#F7F8F4'],
  w: [5, 0.8, '#F4F5F0'],
  r: [6, 0.9, '#FFFFFF'],
  s: [10, 1.5, '#FFFFFF'],
  p: [13, 1.4, '#ECD6A6'],
  m: [18, 1.8, '#EACF98'],
};

/**
 * Streets are drawn in groups, small ones first, so each group can leave the map as it pulls back
 * (as on the reference, where only main roads show far out). from/to: camera distance in metres
 * over which the group fades away.
 */
export const RELIEF_ROAD_GROUPS = [
  { classes: ['v', 'w', 'r'], edge: '#D3D8CF', from: 22_000, to: 42_000 },
  { classes: ['s'], edge: '#CBD1C7', from: 70_000, to: 130_000 },
  { classes: ['p', 'm'], edge: '#CDB279', from: Infinity, to: Infinity },
] as const;

type RGB = [number, number, number];
const rgb = (c: string): RGB => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const HIGH = rgb(RELIEF_COLOURS.high);
const SHADOW = rgb(RELIEF_COLOURS.shadow);
const LIGHT = rgb(RELIEF_COLOURS.light);
export const RELIEF_LAND = rgb(RELIEF_COLOURS.land);
export const RELIEF_WATER = rgb(RELIEF_COLOURS.water);

/**
 * Light on each stored cell, from the north-west: 0 on flat ground, up to 1 facing the light, down
 * to -1 facing away. `exaggerate` steepens the slopes, as printed relief maps do.
 */
export function reliefLight(heights: Float32Array, nx: number, nz: number, cellW: number, cellH: number, exaggerate: number) {
  const out = new Float32Array(nx * nz);
  const l = Math.hypot(1, 1.3, 1);
  const Lx = -1 / l, Ly = 1.3 / l, Lz = -1 / l;
  const at = (i: number, j: number) => Math.max(0, heights[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))]);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      // Horn's slope: eight neighbours, so single-cell noise does not show as speckle.
      const w = at(i - 1, j - 1) + 2 * at(i - 1, j) + at(i - 1, j + 1);
      const e = at(i + 1, j - 1) + 2 * at(i + 1, j) + at(i + 1, j + 1);
      const n = at(i - 1, j - 1) + 2 * at(i, j - 1) + at(i + 1, j - 1);
      const s = at(i - 1, j + 1) + 2 * at(i, j + 1) + at(i + 1, j + 1);
      const dx = ((e - w) / (8 * cellW)) * exaggerate;
      const dz = ((s - n) / (8 * cellH)) * exaggerate;
      const lit = (-dx * Lx + Ly - dz * Lz) / Math.hypot(dx, 1, dz) - Ly;
      out[j * nx + i] = lit > 0 ? lit / (1 - Ly) : lit / Ly;
    }
  }
  return out;
}

const px: RGB = [0, 0, 0];
/** The map's colour for ground of colour `base`, `height` metres above the valley floor, under `light`. Reuses one array. */
export function reliefColour(base: RGB, height: number, light: number): RGB {
  const h = smoothstep(20, 340, height) * 0.85;
  const a = light < 0 ? Math.min(0.8, Math.pow(-light, 0.85) * 0.95) : Math.min(0.75, light * 0.9);
  const to = light < 0 ? SHADOW : LIGHT;
  for (let i = 0; i < 3; i++) {
    const c = base[i] + (HIGH[i] - base[i]) * h;
    px[i] = c + (to[i] - c) * a;
  }
  return px;
}
