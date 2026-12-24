// The Protomaps trial (owner, 24 Dec 2026): district names, and buildings beyond the two city maps
// and the places, from scripts/bake-protomaps.mjs. On with ?extra=protomaps, or in a build made with
// VITE_EXTRA=protomaps. Without it nothing here is loaded and the map is unchanged.
import * as THREE from 'three';
import { paperBuildingGeometry, type CityData } from './realCity';
import { PAPER_OWNER, PAPER_TYPE_COLOUR } from './papercut';

export const EXTRA_ON = (new URLSearchParams(window.location.search).get('extra') ?? import.meta.env.VITE_EXTRA) === 'protomaps';

/** District names show while the camera is between these distances (metres). */
export const DISTRICT_FAR = 17_000;
export const DISTRICT_NEAR = 1_300;

export interface District {
  /** OpenStreetMap's English spelling; a few districts only have an Arabic name. */
  en?: string;
  ar: string;
  x: number;
  z: number;
}
interface ExtraData {
  districts: District[];
  /** h: height in metres (est: 1 when it is an estimate). c: m mosque, h hotel, o other. */
  buildings: { h: number; est?: 1; c: 'm' | 'h' | 'o'; rings: number[][] }[];
}

export async function loadExtra(key: string): Promise<ExtraData> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/protomaps-${key}.json`);
  if (!res.ok) throw new Error(`protomaps-${key}: ${res.status}`);
  return res.json();
}

/** One material for all the extra buildings. uGrow raises each from flat (0.03) to full height (1)
 * from its own foot, so the ones on a mountain rise from its slope. */
export function extraMaterial() {
  const grow = { value: 0.03 };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uGrow = grow;
    s.vertexShader = `attribute float aBase;\nuniform float uGrow;\n${s.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed.y = aBase + (transformed.y - aBase) * uGrow;',
    );
  };
  return { mat, grow };
}

const CELL = 3000;

/** The buildings as one mesh per 3 km square (squares off screen are not drawn), built a square at
 * a time so the page never freezes. `baseAt` gives the ground height, for the 3D mountains. */
export async function addExtraBuildings(
  group: THREE.Group,
  data: ExtraData,
  mat: THREE.Material,
  baseAt: (x: number, z: number) => number,
  alive: () => boolean,
) {
  const cells = new Map<string, ExtraData['buildings']>();
  for (const b of data.buildings) {
    const k = `${Math.floor(b.rings[0][0] / CELL)},${Math.floor(b.rings[0][1] / CELL)}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k)!.push(b);
  }
  const colour = { m: PAPER_OWNER.mosque, h: PAPER_TYPE_COLOUR.h, o: PAPER_TYPE_COLOUR.o };
  for (const list of cells.values()) {
    await new Promise((r) => setTimeout(r));
    if (!alive()) return;
    const bases = new Map<number[][], number>();
    for (const b of list) bases.set(b.rings, baseAt(b.rings[0][0], b.rings[0][1]));
    const city = { buildings: list.map((b) => ({ kind: 'building', ...b })) } as unknown as CityData;
    const counts: [number, number][] = [];
    const geo = paperBuildingGeometry(
      city,
      (b) => colour[b.c as unknown as 'm' | 'h' | 'o'],
      (b) => {
        const y = bases.get(b.rings)!;
        return [y, y + b.h];
      },
      (b, vertices) => counts.push([bases.get(b.rings)!, vertices]),
    );
    if (!geo) continue;
    const base = new Float32Array(geo.attributes.position.count);
    let at = 0;
    for (const [y, n] of counts) base.fill(y, at, (at += n));
    geo.setAttribute('aBase', new THREE.BufferAttribute(base, 1));
    geo.deleteAttribute('uv');
    group.add(new THREE.Mesh(geo, mat));
  }
}

export interface DistrictLabel {
  el: HTMLElement;
  x: number;
  z: number;
  w: number;
  h: number;
  shown: boolean;
}

/** Adds one city's district names to the page, hidden until placed. x and z are scene metres. */
export function districtLabels(layer: HTMLElement, list: District[], ox: number, oz: number): DistrictLabel[] {
  return list.map((d) => {
    const el = document.createElement('span');
    el.className = 'district';
    if (d.en) el.append(d.en);
    const ar = document.createElement('span');
    ar.lang = 'ar';
    ar.dir = 'rtl';
    ar.textContent = d.ar;
    el.append(ar);
    layer.append(el);
    return { el, x: ox + d.x, z: oz + d.z, w: 0, h: 0, shown: false };
  });
}
