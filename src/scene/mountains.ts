// 3D mountains: the real hillside raised out of the map, shaded from the north-west.
// Owner, 10 Dec 2026: after trying cut-card terraces and smooth slopes on Jabal Uhud,
// chose the smooth look, sharp rather than blurry, for the whole map.
//
// Heights are real (Copernicus DEM GLO-30, baked by scripts/bake-mountain.mjs into
// public/data/mountain-*.png), measured above the local valley floor. No exaggeration.
// Colours: the paper map's own bands (src/scene/papercut.ts), chosen by height above the
// valley floor, so the mountain matches the flat map around it.
import * as THREE from 'three';
import { addMountainContours } from './contours';
import { BAND_COLOURS, reliefVertexColours, shadeOf } from './papercut';
import { RELIEF } from './relief';

export type MountainLook = 'off' | 'smooth';

export interface MountainMeta {
  /** Scene metres (this app's projection) of the patch centre, and its half sizes. */
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
  nx: number;
  nz: number;
  /** Stored units per metre in the PNG. */
  metresScale: number;
}

/** Height above the valley floor (m) where each paper band starts; band 4 is the valley floor. Same as scripts/bake-terrain.mjs. */
const EDGES = [0, 120, 200, 300, 420, 560, 740, 980];
const bandOf = (relief: number) => {
  let i = 0;
  while (i < EDGES.length - 1 && relief >= EDGES[i + 1]) i++;
  return Math.min(BAND_COLOURS.length - 1, 4 + i);
};
/** A colour that runs smoothly through the bands as the height rises. */
const blended = new THREE.Color();
function blendColour(palette: THREE.Color[], relief: number) {
  const b = bandOf(relief), i = b - 4;
  const lo = EDGES[i], hi = EDGES[i + 1] ?? lo + 400;
  const f = Math.min(1, Math.max(0, (relief - lo) / (hi - lo)));
  return blended.copy(palette[b]).lerp(palette[Math.min(palette.length - 1, b + 1)], f);
}

/** Real height above the valley floor (m) at a scene position, eased to zero at the patch edge. */
export function reliefAt(R: Float32Array, m: MountainMeta, x: number, z: number): number {
  const cell = (m.halfX * 2) / m.nx;
  const u = (x - (m.x - m.halfX)) / cell - 0.5;
  const v = (z - (m.z - m.halfZ)) / cell - 0.5;
  if (u < 0 || v < 0 || u > m.nx - 1 || v > m.nz - 1) return 0;
  const i = Math.min(m.nx - 2, Math.floor(u)), j = Math.min(m.nz - 2, Math.floor(v));
  const fx = u - i, fy = v - j, k = j * m.nx + i;
  const b = (R[k] * (1 - fx) + R[k + 1] * fx) * (1 - fy) + (R[k + m.nx] * (1 - fx) + R[k + m.nx + 1] * fx) * fy;
  return b * edgeFade(m, x, z);
}

/** 0 at the patch edge, 1 from a tenth of the patch inside it, so the mountain meets the flat map. */
function edgeFade(m: MountainMeta, x: number, z: number) {
  const d = Math.min(m.halfX - Math.abs(x - m.x), m.halfZ - Math.abs(z - m.z));
  const t = Math.min(1, Math.max(0, d / Math.min(400, Math.min(m.halfX, m.halfZ) * 0.3)));
  return t * t * (3 - 2 * t);
}

/**
 * Builds the mountain as one mesh at the full baked detail (one vertex per cell), so ridges and
 * gullies stay sharp. `R` gives its shape (height above the nearby valley floor); `mapR` is the
 * height above the map's own valley floor, used for its colour, shading and contour lines exactly
 * as on the ground, so where the mountain settles onto the map at its edges the two match.
 * Cells with no height are left out, so the map shows there.
 */
export function mountainMesh(R: Float32Array, mapR: Float32Array, m: MountainMeta): THREE.Mesh {
  const cell = (m.halfX * 2) / m.nx;
  const cols = m.nx, rows = m.nz;
  const pos = new Float32Array(cols * rows * 3);
  const col = new Float32Array(cols * rows * 3);
  const map = new Float32Array(cols * rows * 2);
  const hs = new Float32Array(cols * rows);
  const shade = shadeOf(mapR, cols, rows, cell, cell, 0);
  const palette = BAND_COLOURS.map((c) => new THREE.Color(c));
  const terrain = RELIEF ? reliefVertexColours(mapR, cols, rows, cell) : null;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = m.x - m.halfX + (c + 0.5) * cell;
      const z = m.z - m.halfZ + (r + 0.5) * cell;
      const k = r * cols + c;
      const h = R[k] * edgeFade(m, x, z);
      hs[k] = h;
      pos.set([x, h, z], k * 3);
      const p = terrain
        ? blended.setRGB(terrain[k * 3] / 255, terrain[k * 3 + 1] / 255, terrain[k * 3 + 2] / 255, THREE.SRGBColorSpace)
        : blendColour(palette, mapR[k]);
      col.set([p.r, p.g, p.b], k * 3);
      map[k * 2] = mapR[k];
      map[k * 2 + 1] = shade[k];
    }
  }
  // Only the cells that rise a few metres above the map.
  const min = 3;
  const idx: number[] = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      if (Math.max(hs[a], hs[b], hs[d], hs[e]) < min) continue;
      idx.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aMap', new THREE.BufferAttribute(map, 2));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  // Shading, and contour lines when zoomed out, as on the ground (src/scene/contours.ts).
  // The shaded terrain map's shading is already in the colours.
  if (!RELIEF) addMountainContours(mat);
  return new THREE.Mesh(geo, mat);
}
