// 3D mountains: the real hillside raised out of the map, shaded from the north-west.
// Owner, 10 Dec 2026: after trying cut-card terraces and smooth slopes on Jabal Uhud,
// chose the smooth look, sharp rather than blurry, for the whole map.
//
// Heights are real (Copernicus DEM GLO-30, baked by scripts/bake-mountain.mjs into
// public/data/mountain-*.png), measured above the local valley floor. No exaggeration.
// Colours: the paper map's own bands (src/scene/papercut.ts), chosen by height above the
// valley floor, so the mountain matches the flat map around it.
import * as THREE from 'three';
import { BAND_COLOURS } from './papercut';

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
 * Builds the mountain as one mesh at the full baked detail (one vertex per cell),
 * so ridges and gullies stay sharp. Cells with no height are left out, so the map shows there.
 */
export function mountainMesh(R: Float32Array, m: MountainMeta): THREE.Mesh {
  const cell = (m.halfX * 2) / m.nx;
  const cols = m.nx, rows = m.nz;
  const pos = new Float32Array(cols * rows * 3);
  const col = new Float32Array(cols * rows * 3);
  const hs = new Float32Array(cols * rows);
  const palette = BAND_COLOURS.map((c) => new THREE.Color(c));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = m.x - m.halfX + (c + 0.5) * cell;
      const z = m.z - m.halfZ + (r + 0.5) * cell;
      const k = r * cols + c;
      const h = R[k] * edgeFade(m, x, z);
      hs[k] = h;
      pos.set([x, h, z], k * 3);
      // Blend from one band colour into the next, so the colours follow the slope without hard edges.
      const p = blendColour(palette, h);
      col.set([p.r, p.g, p.b], k * 3);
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
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // Hill shading baked into the colours, lit from the north-west like the ground map,
  // so the slopes read clearly whatever the sun in the scene is doing.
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
  geo.deleteAttribute('normal');
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  // Contour lines for the contour look, drawn in the shader from each point's height, so they
  // stay one pixel sharp at any zoom: every 20 m, bolder every 100 m (same as the ground near the cities).
  const uniforms = { uContour: { value: 0 } };
  mat.userData.contour = uniforms.uContour;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uContour = uniforms.uContour;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vRelief;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRelief = position.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uContour;
varying float vRelief;
float contourLine(float h, float interval, float width) {
  float t = h / interval;
  float w = fwidth(t);
  float d = abs(fract(t - 0.5) - 0.5) / max(w, 1e-4); // pixels from the nearest line
  float room = 1.0 - smoothstep(0.15, 0.35, w);         // fade lines that crowd together
  return (1.0 - smoothstep(width * 0.5, width * 0.5 + 0.8, d)) * room * step(interval * 0.5, h);
}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
if (uContour > 0.5) {
  float a = max(contourLine(vRelief, 20.0, 1.2) * 0.45, contourLine(vRelief, 100.0, 2.0) * 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.502, 0.361, 0.235), a);
}`,
      );
  };
  return new THREE.Mesh(geo, mat);
}

/** Turns the contour lines on a mountain built by mountainMesh on or off. */
export function setMountainContours(mesh: THREE.Mesh, on: boolean) {
  const u = (mesh.material as THREE.Material).userData.contour as { value: number } | undefined;
  if (u) u.value = on ? 1 : 0;
}
