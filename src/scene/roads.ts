// Roads drawn as real lines (owner, 11 Dec 2026: "the roads are blur.."), not painted into the
// ground picture, so they stay sharp at every zoom. Each street is a flat ribbon on the map, its
// width in metres but never thinner than a few screen pixels, with a warm edge underneath.
// Data: scripts/bake-roads.mjs. Colours: ROAD_MAP in papercut.ts (placeholders).
import * as THREE from 'three';
import { ROAD_MAP, type RoadMapData } from './papercut';

/** Drawn from the bottom up, so main roads cross over small streets. */
const ORDER = ['v', 'w', 'r', 's', 'p', 'm'] as const;

const VERTEX = /* glsl */ `
attribute vec2 aOff;
attribute float aWidth;
attribute float aLeast;
attribute vec3 color;
uniform float uPx;    // metres per screen pixel, one metre from the camera
uniform float uEdge;  // extra width of the edge, in pixels
varying vec3 vColor;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float px = length(cameraPosition - wp.xyz) * uPx;
  float hw = max(aWidth * 0.5, aLeast * 0.5 * px) + uEdge * 0.5 * px;
  wp.xz += aOff * hw;
  vColor = color;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FRAGMENT = /* glsl */ `
uniform float uOpacity;
uniform vec3 uTint;
uniform float uUseTint;
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(mix(vColor, uTint, uUseTint), uOpacity);
  #include <colorspace_fragment>
}`;

/** One city's roads: an edge mesh and a fill mesh sharing one geometry. */
export function roadMeshes(
  data: Pick<RoadMapData, 'roads'>,
  groundAt: (x: number, z: number) => number = () => 0,
  style: { classes: readonly string[]; colours: Record<string, [number, number, string]>; edge: string; edgePx?: number } = { classes: ORDER, colours: ROAD_MAP.roads, edge: ROAD_MAP.edge },
) {
  const pos: number[] = [], off: number[] = [], width: number[] = [], least: number[] = [], col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  for (const cls of ORDER) {
    if (!style.classes.includes(cls)) continue;
    const [metres, leastPx, fill] = style.colours[cls];
    c.set(fill);
    for (const l of data.roads[cls]) {
      const n = l.length / 2;
      if (n < 2) continue;
      const start = pos.length / 3;
      for (let i = 0; i < n; i++) {
        const x = l[i * 2], z = l[i * 2 + 1];
        // Direction in and out of this point, and the mitred sideways direction between them.
        const pi = Math.max(0, i - 1), ni = Math.min(n - 1, i + 1);
        let ax = x - l[pi * 2], az = z - l[pi * 2 + 1];
        let bx = l[ni * 2] - x, bz = l[ni * 2 + 1] - z;
        const al = Math.hypot(ax, az) || 1, bl = Math.hypot(bx, bz) || 1;
        ax /= al; az /= al; bx /= bl; bz /= bl;
        if (i === 0) { ax = bx; az = bz; }
        if (i === n - 1) { bx = ax; bz = az; }
        let sx = -(az + bz), sz = ax + bx;
        const sl = Math.hypot(sx, sz) || 1;
        sx /= sl; sz /= sl;
        const m = Math.min(2, 1 / Math.max(0.5, sx * -bz + sz * bx));
        // On a 3D mountain the street follows its surface.
        const y = groundAt(x, z);
        for (const side of [-1, 1]) {
          pos.push(x, y, z);
          off.push(sx * m * side, sz * m * side);
          width.push(metres);
          least.push(leastPx);
          col.push(c.r, c.g, c.b);
        }
        if (i > 0) {
          const a = start + (i - 1) * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aOff', new THREE.Float32BufferAttribute(off, 2));
  geo.setAttribute('aWidth', new THREE.Float32BufferAttribute(width, 1));
  geo.setAttribute('aLeast', new THREE.Float32BufferAttribute(least, 1));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  // Roads lie flat on a wide map: never cull them by the bounding box of a single point.
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  const make = (edge: boolean) =>
    new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uPx: { value: 0.001 },
        uEdge: { value: edge ? (style.edgePx ?? 1.6) : 0 },
        uOpacity: { value: 1 },
        uTint: { value: new THREE.Color(style.edge) },
        uUseTint: { value: edge ? 1 : 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  const edge = new THREE.Mesh(geo, make(true));
  const fill = new THREE.Mesh(geo, make(false));
  edge.renderOrder = 2.1;
  fill.renderOrder = 2.2;
  edge.frustumCulled = fill.frustumCulled = false;
  return { edge, fill };
}

/** Updates a road mesh for this frame: pixel size from the camera, and how much it shows (0 to 1). */
export function updateRoads(mesh: THREE.Mesh, camera: THREE.PerspectiveCamera, viewportHeight: number, opacity: number) {
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  u.uPx.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / Math.max(1, viewportHeight);
  u.uOpacity.value = opacity;
  mesh.visible = opacity > 0.001;
}
