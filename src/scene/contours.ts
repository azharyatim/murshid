// Contour lines, drawn live in the graphics shader so they stay one pixel sharp at every zoom.
// Owner, 11 Dec 2026: "when the zoom is far out, only show the contour map, when it closes in,
// replace the contour with the smooth version". So the lines fade in as the camera pulls back
// (CONTOUR_FADE, set from the camera distance in CityScene) and are gone close in.
//
// Heights are metres above the local valley floor (as everywhere on this map), not above sea
// level, so a line is not a true altitude.
import * as THREE from 'three';
import { BAND_COLOURS } from './papercut';

/** 0 = smooth look only, 1 = contour lines fully shown. Shared by every material below. */
export const CONTOUR_FADE = { value: 0 };

/** The plain paper colour of the contour look: the map's valley-floor colour. */
const PAPER = { value: new THREE.Color(BAND_COLOURS[4]) };

/** Camera distances (m) where the lines start to fade in, and where they are fully shown. */
export const CONTOUR_START = 12_000;
export const CONTOUR_FULL = 18_000;

/** Line colour: a warm brown, as on printed topographic maps. */
// Cool grey-green, the reference page's hill-shade tone (was warm brown 0.502, 0.361, 0.235).
const LINE = 'vec3(0.369, 0.431, 0.439)';

/** GLSL: how much of a line (0..1) sits at this pixel, for lines every `interval` metres. */
const CONTOUR_GLSL = `
uniform float uContour;
uniform vec3 uPaper;
float contourLine(float h, float interval, float width) {
  float t = h / interval;
  float w = fwidth(t);
  float d = abs(fract(t - 0.5) - 0.5) / max(w, 1e-4); // pixels from the nearest line
  float room = 1.0 - smoothstep(0.18, 0.4, w);          // lines that crowd together fade instead of smudging
  return (1.0 - smoothstep(width * 0.5, width * 0.5 + 0.9, d)) * room * step(interval * 0.5, h);
}
// Close in: the road map (owner, 11 Dec 2026: "swap the smooth map with a road map"), with soft
// hill shading so the mountains still read. Plain layers (the wide region map and the 3D
// mountains, which have no streets) show plain paper there. Far out (owner: "the smooth version is
// hidden when it's zoomed out far"): plain paper with the contour lines alone, no shading.
// The shading was worked out for screen colours, so it is turned into light (power 2.2) here.
// A shading below 0 marks water, which keeps its own colour.
vec3 withContours(vec3 c, float h, float shade, float minor, float major, float plain) {
  float land = smoothstep(0.0, 0.5, shade);
  vec3 base = mix(c, uPaper, land * plain);
  float soft = 1.0 + (mix(1.0, shade, land) - 1.0) * 0.35;
  vec3 near = base * pow(max(soft, 0.0), 2.2);
  if (uContour <= 0.0) return near;
  c = mix(near, mix(c, uPaper, land), uContour);
  // Bolder line every major metres: owner, 13 Dec 2026, asked for it lighter and 1-2px thinner
  // (was 1.8px wide at 0.85 strength). It now sits a little darker than the fine lines, not wider.
  float a = max(contourLine(h, minor, 1.1) * 0.5, contourLine(h, major, 0.8) * 0.6);
  return mix(c, ${LINE}, a * uContour);
}`;

/**
 * Adds contour lines to a ground image's material. `heights` is a float texture lined up with
 * the material's own image (see contourHeights in papercut.ts).
 */
export function addGroundContours(mat: THREE.MeshBasicMaterial, heights: THREE.Texture, minor: number, major: number, plain = false) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uContour = CONTOUR_FADE;
    sh.uniforms.uPaper = PAPER;
    sh.uniforms.uHeights = { value: heights };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uHeights;${CONTOUR_GLSL}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
#ifdef USE_MAP
vec2 hs = texture2D(uHeights, vMapUv).rg;
diffuseColor.rgb = withContours(diffuseColor.rgb, hs.r, hs.g, ${minor.toFixed(1)}, ${major.toFixed(1)}, ${plain ? '1.0' : '0.0'});
#endif`,
      );
  };
  mat.customProgramCacheKey = () => `ground-contours-${minor}-${major}-${plain}`;
  mat.needsUpdate = true;
}

/**
 * Adds shading and contour lines to a 3D mountain. Its `aMap` attribute holds, per point, the
 * height above the map's own valley floor and the hill shading, the same as the ground's.
 */
export function addMountainContours(mat: THREE.MeshBasicMaterial) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uContour = CONTOUR_FADE;
    sh.uniforms.uPaper = PAPER;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aMap;\nvarying vec2 vMap;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMap = aMap;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vMap;${CONTOUR_GLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = withContours(diffuseColor.rgb, vMap.x, vMap.y, 20.0, 100.0, 1.0);');
  };
  mat.customProgramCacheKey = () => 'mountain-contours';
}

/** A float texture of (height, shading) pairs from contourData, rows from the south edge up. */
export function heightTexture(data: Float32Array, w: number, h: number) {
  const half = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.min(60000, data[i]));
  const tex = new THREE.DataTexture(half, w, h, THREE.RGFormat, THREE.HalfFloatType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
