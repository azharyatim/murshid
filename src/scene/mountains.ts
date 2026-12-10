// 3D mountain trial (owner, 10 Dec 2026): two ways to raise a mountain out of the
// paper map, built around Jabal Uhud first so the owner can compare them.
//
//   terraces: each 30 m of height is its own flat paper layer, like a cut-card contour model.
//   smooth:   the real hillside, shaded by the sun, in the same paper colours.
//
// Heights are real (Copernicus DEM GLO-30, baked by scripts/bake-mountain.mjs into
// public/data/mountain-*.png), measured above the local valley floor. No exaggeration.
// Colours: the paper map's own bands (src/scene/papercut.ts), chosen by height above the
// valley floor, so the mountain matches the flat map around it.
import * as THREE from 'three';
import { BAND_COLOURS } from './papercut';

export type MountainLook = 'off' | 'terraces' | 'smooth';

export interface MountainMeta {
  /** Scene metres (this app's projection) of the patch centre, and its half sizes. */
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
  nx: number;
  nz: number;
  metresPerStep: number;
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

/** Height of one terrace (m). */
export const TERRACE_STEP = 30;

/** Real height above the valley floor (m) at a scene position, eased to zero at the patch edge. */
export function reliefAt(bytes: Uint8Array, m: MountainMeta, x: number, z: number): number {
  const cell = (m.halfX * 2) / m.nx;
  const u = (x - (m.x - m.halfX)) / cell - 0.5;
  const v = (z - (m.z - m.halfZ)) / cell - 0.5;
  if (u < 0 || v < 0 || u > m.nx - 1 || v > m.nz - 1) return 0;
  const i = Math.min(m.nx - 2, Math.floor(u)), j = Math.min(m.nz - 2, Math.floor(v));
  const fx = u - i, fy = v - j, k = j * m.nx + i;
  const b = (bytes[k] * (1 - fx) + bytes[k + 1] * fx) * (1 - fy) + (bytes[k + m.nx] * (1 - fx) + bytes[k + m.nx + 1] * fx) * fy;
  return b * m.metresPerStep * edgeFade(m, x, z);
}

/** 0 at the patch edge, 1 from 400 m inside it, so the mountain meets the flat map. */
function edgeFade(m: MountainMeta, x: number, z: number) {
  const d = Math.min(m.halfX - Math.abs(x - m.x), m.halfZ - Math.abs(z - m.z));
  const t = Math.min(1, Math.max(0, d / 400));
  return t * t * (3 - 2 * t);
}

/** The height a look shows at a point: terraces round down to their layer. */
export function lookHeight(look: MountainLook, relief: number) {
  if (look === 'terraces') return Math.floor(relief / TERRACE_STEP) * TERRACE_STEP;
  return relief;
}

/**
 * Builds one look as a single mesh. The smooth slopes use every second cell (40 m),
 * which is enough for a soft surface. The terraces are traced separately (terraceMesh).
 * Cells with no height are left out, so the flat paper map shows there.
 */
export function mountainMesh(bytes: Uint8Array, m: MountainMeta, look: Exclude<MountainLook, 'off'>): THREE.Mesh {
  if (look === 'terraces') return terraceMesh(bytes, m);
  const step = 2;
  const cell = (m.halfX * 2) / m.nx;
  const cols = Math.floor((m.nx - 1) / step) + 1;
  const rows = Math.floor((m.nz - 1) / step) + 1;
  const pos = new Float32Array(cols * rows * 3);
  const col = new Float32Array(cols * rows * 3);
  const hs = new Float32Array(cols * rows);
  const palette = BAND_COLOURS.map((c) => new THREE.Color(c));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = c * step, j = r * step;
      const x = m.x - m.halfX + (i + 0.5) * cell;
      const z = m.z - m.halfZ + (j + 0.5) * cell;
      const relief = bytes[j * m.nx + i] * m.metresPerStep * edgeFade(m, x, z);
      const h = relief;
      const k = r * cols + c;
      hs[k] = h;
      pos.set([x, h, z], k * 3);
      // Smooth slopes: blend from one band colour into the next, so the colours follow the slope without hard edges.
      const p = blendColour(palette, h);
      col.set([p.r, p.g, p.b], k * 3);
    }
  }
  // Only the cells that rise a few metres above the map.
  const min = 4;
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
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // Hill shading baked into the colours, lit from the north-west like the paper map's own
  // card shadows, so the slopes read clearly whatever the sun in the scene is doing.
  const n = geo.getAttribute('normal');
  const L = new THREE.Vector3(-1, 1.3, -1).normalize();
  for (let k = 0; k < cols * rows; k++) {
    const lit = n.getX(k) * L.x + n.getY(k) * L.y + n.getZ(k) * L.z;
    // Flat ground keeps its exact colour; slopes facing the light brighten, slopes facing away darken.
    const f = Math.min(1.2, Math.max(0.5, 1 + 1.4 * (lit - L.y)));
    col[k * 3] *= f;
    col[k * 3 + 1] *= f;
    col[k * 3 + 2] *= f;
  }
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  return new THREE.Mesh(geo, mat);
}

/**
 * Terraces as cut card: for each 30 m layer, the area above that height becomes a flat
 * top with a straight wall down its edge. The outlines are traced across each 20 m cell
 * (marching squares), so they follow the real contour instead of stepping cell by cell.
 */
function terraceMesh(bytes: Uint8Array, m: MountainMeta): THREE.Mesh {
  const cell = (m.halfX * 2) / m.nx;
  const R = new Float32Array(m.nx * m.nz);
  for (let j = 0; j < m.nz; j++)
    for (let i = 0; i < m.nx; i++) {
      const x = m.x - m.halfX + (i + 0.5) * cell, z = m.z - m.halfZ + (j + 0.5) * cell;
      R[j * m.nx + i] = bytes[j * m.nx + i] * m.metresPerStep * edgeFade(m, x, z);
    }
  const palette = BAND_COLOURS.map((c) => new THREE.Color(c));
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  const tri = (p: number[][], n: number[], c: THREE.Color) => {
    // Wind each triangle to face along its normal.
    const [a, b, d] = p;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    const order = cx * n[0] + cy * n[1] + cz * n[2] >= 0 ? [a, b, d] : [a, d, b];
    for (const v of order) {
      pos.push(v[0], v[1], v[2]);
      nor.push(n[0], n[1], n[2]);
      col.push(c.r, c.g, c.b);
    }
  };
  const S = TERRACE_STEP;
  for (let j = 0; j < m.nz - 1; j++) {
    for (let i = 0; i < m.nx - 1; i++) {
      const x0 = m.x - m.halfX + (i + 0.5) * cell, z0 = m.z - m.halfZ + (j + 0.5) * cell;
      // Corners around the cell: (0,0) (1,0) (1,1) (0,1).
      const v = [R[j * m.nx + i], R[j * m.nx + i + 1], R[(j + 1) * m.nx + i + 1], R[(j + 1) * m.nx + i]];
      const cx = [x0, x0 + cell, x0 + cell, x0], cz = [z0, z0, z0 + cell, z0 + cell];
      const lo = Math.min(...v), hi = Math.max(...v);
      // Layers whose edge crosses this cell, plus the highest layer that covers it whole.
      const first = Math.max(1, Math.floor(lo / S)), last = Math.floor(hi / S);
      if (last < 1) continue;
      // Outward (downhill) direction, for the walls.
      const gx = v[1] + v[2] - v[0] - v[3], gz = v[3] + v[2] - v[0] - v[1];
      const gl = Math.hypot(gx, gz) || 1;
      const out = [-gx / gl, 0, -gz / gl];
      for (let L = first; L <= last; L++) {
        const t = L * S, y = t;
        const poly: number[][] = [], cross: number[][] = [];
        for (let k = 0; k < 4; k++) {
          const k2 = (k + 1) % 4;
          if (v[k] >= t) poly.push([cx[k], y, cz[k]]);
          if (v[k] >= t !== v[k2] >= t) {
            const f = (t - v[k]) / (v[k2] - v[k]);
            const pt = [cx[k] + (cx[k2] - cx[k]) * f, y, cz[k] + (cz[k2] - cz[k]) * f];
            poly.push(pt);
            cross.push(pt);
          }
        }
        // A whole cell under a higher layer is hidden: skip its top.
        if (!(L < last && lo >= t + S) && poly.length >= 3) {
          const c = palette[bandOf(t)];
          for (let q = 1; q < poly.length - 1; q++) tri([poly[0], poly[q], poly[q + 1]], [0, 1, 0], c);
        }
        // Walls down to the layer below, along the traced edge.
        const wc = palette[bandOf(t - S)];
        for (let q = 0; q + 1 < cross.length; q += 2) {
          const a = cross[q], b = cross[q + 1];
          const a0 = [a[0], y - S, a[2]], b0 = [b[0], y - S, b[2]];
          tri([a0, b0, b], out, wc);
          tri([a0, b, a], out, wc);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
}
