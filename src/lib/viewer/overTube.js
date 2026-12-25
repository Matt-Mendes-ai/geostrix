// TASKS.csv #5715 — a grade marker narrower than the interval tube on its hole (lithology, alteration, veins…) was inside it and could not be
// seen. With ONE element shown and such a tube drawn, the markers above the lowest class of the colour scale start a little outside the tube
// and grow with the grade from there; the lowest class keeps its size, so the tube still reads along low-grade lengths. The order of size by
// grade is unchanged, and with no interval tube drawn nothing changes. Drawing (the vertex shader) and picking use the same factor.
import * as THREE from "three";
import { COLLAR_MARKER_UNIFORMS } from "./collarMarkerShader.js";
import { tubeUniformsFor, isTubeProto } from "./tubeShader.js";
import { tubePixelScale, TUBE_PICK_PX } from "./tubePick.js";
import { assaySizeFor } from "./assaySize.js";
import { isLight } from "./lightDrawing.js";

const START = 1.15, SPAN = 0.9; // of the tube's drawn radius: where the second class starts, and how much the sizes spread above it

// the drawn tube the markers must clear: its radius in metres and the pixel floor / cap of its layer; uOverR 0: none, nothing changes
export const OVER_UNIFORMS = { uOverR: { value: 0 }, uOverMinPx: { value: 0 }, uOverMaxPx: { value: 1e9 }, uViewportH: COLLAR_MARKER_UNIFORMS.uViewportH };

// the marker radii (m) that bound the rule, for an element's style and its size range: up to r0 a marker keeps its size; rTop is the largest.
// r0 is the top of the lowest class of the colour scale in use; with no classes, the element's median (any element, any unit)
export function overSpec(style, range) {
  if (!style?.wide) return null; // Matt, 2026-12-25: markers keep their true size unless this element's "Wider high grades" is ticked
  const tops = (style?.breaks || []).map((b) => b?.max).filter(Number.isFinite);
  const low = tops.length ? tops.reduce((a, b) => Math.min(a, b)) : range?.p50;
  const rTop = assaySizeFor(range?.max, range, style);
  return Number.isFinite(low) && rTop > 0 ? { r0: assaySizeFor(low, range, style), rTop } : null;
}

// the factor on a marker of radius r (m) by a tube drawn T metres in radius: the shader's arithmetic (tested)
export function overFactor(r, r0, rTop, T) {
  if (!(T > 0) || !(r > r0 + 1e-4) || !(rTop > r0)) return 1;
  return Math.max(r, T * START + ((r - r0) / (rTop - r0)) * T * SPAN) / r;
}
// the tube's drawn radius in metres at a view depth (null: orthographic)
export function drawnTubeRadius(depth, proj11, viewportH = OVER_UNIFORMS.uViewportH.value) {
  const R = OVER_UNIFORMS.uOverR.value;
  if (!(R > 0) || !(proj11 > 0) || !(viewportH > 0)) return R;
  const perM = (proj11 * 0.5 * viewportH) / (depth == null ? 1 : Math.max(1e-6, depth));
  return Math.min(Math.max(R * perM, OVER_UNIFORMS.uOverMinPx.value), OVER_UNIFORMS.uOverMaxPx.value) / perM;
}

const BODY = `
  mat4 gsInst = instanceMatrix;
  float gsR = length((modelMatrix * gsInst * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
  float gsK = 1.0;
  if (uOverR > 0.0 && uOverRTop > uOverR0 && gsR > uOverR0 + 1e-4) {
    vec4 gsC = modelViewMatrix * gsInst * vec4(0.0, 0.0, 0.0, 1.0);
    float gsPerM = projectionMatrix[1][1] * 0.5 * uViewportH / (projectionMatrix[3][3] == 1.0 ? 1.0 : max(1e-6, -gsC.z));
    float gsT = min(max(uOverR * gsPerM, uOverMinPx), uOverMaxPx) / gsPerM;
    gsK = max(gsR, gsT * ${START} + (gsR - uOverR0) / (uOverRTop - uOverR0) * gsT * ${SPAN}) / gsR;
  }
  vec3 gsLocal = transformed; if (uOverAlong > 0.5) gsLocal.xz *= gsK; else gsLocal *= gsK;
  vec4 mvPosition = modelViewMatrix * gsInst * vec4(gsLocal, 1.0);
  gl_Position = projectionMatrix * mvPosition;
`;
export const overVertex = (src) => `uniform float uOverR;\nuniform float uOverMinPx;\nuniform float uOverMaxPx;\nuniform float uOverR0;\nuniform float uOverRTop;\nuniform float uOverAlong;\nuniform float uViewportH;\n${src.replace("#include <project_vertex>", BODY)}`;
function onBeforeCompile(sh) { Object.assign(sh.uniforms, OVER_UNIFORMS, this.userData.overU); sh.vertexShader = overVertex(sh.vertexShader); }
const cacheKey = () => "gs-over-tube";

// the widest interval tube now drawn in the scene beside the assay group: -> OVER_UNIFORMS. The assay group's own cylinders are not counted.
export function refreshOverTube(assayGroup) {
  let R = 0, min = 0, max = 1e9;
  const see = (c) => {
    if (c.visible === false) return;
    if (!c.material?.userData?.pixelTube) { if (c.children?.length) c.children.forEach(see); return; }
    let r;
    if (c.isInstancedMesh) {
      const a = c.instanceMatrix.array, at = c.instanceMatrix.version;
      if (c.userData.tubeR?.at !== at) { let m = 0; for (let i = 0; i < c.count; i++) m = Math.max(m, Math.hypot(a[i * 16], a[i * 16 + 1], a[i * 16 + 2])); c.userData.tubeR = { at, r: m }; }
      r = c.userData.tubeR.r;
    } else r = c.scale.x;
    if (r > R) { const u = tubeUniformsFor(c.material.userData.tubeLayer); R = r; min = u.uTubeMinPx.value; max = u.uTubeMaxPx.value; }
  };
  for (const g of assayGroup.parent?.children || []) if (g !== assayGroup && g.isGroup) see(g);
  OVER_UNIFORMS.uOverR.value = R; OVER_UNIFORMS.uOverMinPx.value = min; OVER_UNIFORMS.uOverMaxPx.value = max;
}

// puts the rule on an assay group's marker batches (spec from overSpec), or takes it off (null: several elements, which stand beside the hole)
export function markOverTube(group, spec) {
  if (isLight()) spec = null; // wider markers are more pixels to fill: not in light drawing
  if (!spec) OVER_UNIFORMS.uOverR.value = 0; // off: picking and its boxes are as without this file
  group.userData.overSpec = spec;
  group.traverse((c) => {
    if (!c.isInstancedMesh || !c.userData.compact) return;
    if (!c.material.userData.overU) {
      if (!spec) return;
      c.material.userData.overU = { uOverR0: { value: 0 }, uOverRTop: { value: 0 }, uOverAlong: { value: isTubeProto(c.geometry) ? 1 : 0 } };
      c.material.onBeforeCompile = onBeforeCompile;
      c.material.customProgramCacheKey = cacheKey;
      c.material.needsUpdate = true;
      c.onBeforeRender = () => { if (c.userData.over) refreshOverTube(group); };
    }
    c.userData.over = spec || null;
    c.material.userData.overU.uOverR0.value = spec?.r0 ?? 0;
    c.material.userData.overU.uOverRTop.value = spec?.rTop ?? 0;
  });
}

// picking: the factor on instance i of a marked batch as the camera draws it
const _c = new THREE.Vector3();
export function overFactorAt(batch, matrixWorld, camera) {
  const spec = batch.userData.over, p = camera?.projectionMatrix?.elements;
  if (!spec || !p || !(OVER_UNIFORMS.uOverR.value > 0)) return 1;
  const e = matrixWorld.elements, r = Math.hypot(e[0], e[1], e[2]);
  const depth = p[15] === 1 ? null : -_c.set(e[12], e[13], e[14]).applyMatrix4(camera.matrixWorldInverse).z;
  return overFactor(r, spec.r0, spec.rTop, drawnTubeRadius(depth, p[5]));
}
// picking: how far the pick tree's boxes must be widened for enlarged markers, in tubePixelScale's terms (metres = c + k * depth, per TUBE_PICK_PX)
export function overPickScale(camera) {
  const R = OVER_UNIFORMS.uOverR.value, s = R > 0 ? tubePixelScale(camera) : null;
  if (!s) return null;
  const grow = (START + SPAN) / TUBE_PICK_PX, min = Math.max(OVER_UNIFORMS.uOverMinPx.value, TUBE_PICK_PX);
  return { c: grow * (R + min * s.c), k: grow * min * s.k };
}
