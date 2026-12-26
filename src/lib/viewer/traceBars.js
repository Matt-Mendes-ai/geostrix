// TASKS.csv #3943 — the bars along the trace (lib/traceBarsData.js says which and how long), drawn as ONE instanced quad mesh per set: each
// instance is an interval's bar, placed in the vertex shader beside the trace IN THE SCREEN PLANE (perpendicular to the trace as seen), so the
// bars read the same however the view turns. Along the trace a bar spans its interval (metres); across it its lane starts BAR_GAP_PX + lane x
// (BAR_PX + BAR_GAP_PX) pixels from the trace and the bar is f x BAR_PX pixels long, at any zoom (the legend's bar scale holds on screen).
// One draw call per set, no picking (Identify reads the intervals and assays as before).
import * as THREE from "three";
import { COLLAR_MARKER_UNIFORMS } from "./collarMarkerShader.js";
import { traceLookup } from "./modelHelpers.js";

import { BAR_PX, BAR_GAP_PX } from "./traceBarsSize.js";
export { BAR_PX, BAR_GAP_PX };

const VERT = `
attribute vec3 aMid;
attribute vec3 aDir;
attribute vec3 aBar; // x: interval length (m), y: lane, z: f (0-1)
attribute vec3 aColour;
uniform float uViewportH;
uniform float uBarPx;
uniform float uGapPx;
uniform float uClearM;
uniform float uBasePx;
uniform float uTubeMinPx;
uniform float uTubeMaxPx;
varying vec3 vColour;
#include <clipping_planes_pars_vertex>
void main() {
  vColour = aColour;
  vec4 p = modelViewMatrix * vec4(aMid + aDir * (position.y * aBar.x), 1.0);
  vec4 mvPosition = p; // #5812 — a slice cuts a bar where it cuts the hole, not where the bar stands
  #include <clipping_planes_vertex>
  vec3 d = normalize((modelViewMatrix * vec4(aDir, 0.0)).xyz);
  vec3 perp = cross(d, vec3(0.0, 0.0, 1.0));
  float pl = length(perp.xy);
  perp = pl > 1e-3 ? vec3(perp.xy / pl, 0.0) : vec3(1.0, 0.0, 0.0);
  float depth = projectionMatrix[3][3] == 1.0 ? 1.0 : max(1e-6, -p.z);
  float pxToView = depth / (projectionMatrix[1][1] * 0.5 * uViewportH);
  float barPx = uBarPx, gapPx = uGapPx, clearPx = 0.0;
  if (uClearM > 0.0) { // #5776 — a strip follows its tube on screen (followTube in traceBarsSize.js)
    clearPx = clamp(uClearM / pxToView, uTubeMinPx, uTubeMaxPx) * length(perp * mat3(modelViewMatrix)); // #5814 — as wide as the tube is drawn; #5825 — and as vertical exaggeration stretches it across
    barPx = min(uBarPx, max(3.0, 2.0 * clearPx));
    gapPx = min(uGapPx, max(2.0, uGapPx * barPx / uBarPx));
  }
  float across = (clearPx + uBasePx + gapPx + aBar.y * (barPx + gapPx) + position.x * aBar.z * barPx) * pxToView;
  p.xyz += perp * across;
  gl_Position = projectionMatrix * p;
}`;
const FRAG = `
varying vec3 vColour;
uniform float uOpacity;
#include <clipping_planes_pars_fragment>
void main() {
  #include <clipping_planes_fragment>
  gl_FragColor = vec4(vColour, uOpacity);
  #include <colorspace_fragment>
}`; // the colour as the legend shows it, not its darker linear value

// the unit bar: x 0..1 across (out from the trace), y -0.5..0.5 along it
let unitQuad = null;
function quad() {
  if (unitQuad) return unitQuad;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, 0, 0.5, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  unitQuad = g;
  return g;
}

// TASKS.csv #5792 — where each hole's bars stand: lookOf(hole_id) for traceBarsMesh, null for a hole with no trace or switched off (holes[id] === false)
export function shownLooks(traces, holes) {
  const looks = new Map(), traceOf = new Map((traces || []).map((t) => [t.hole_id, t.pts]));
  return (h) => { if (!looks.has(h)) looks.set(h, traceOf.has(h) && holes?.[h] !== false ? traceLookup(traceOf.get(h)) : null); return looks.get(h); };
}

// bars: [{ hole_id, from, to, lane, f }]; lookOf(hole_id) -> { at(md) -> {x,y,z} } | null; colourOf(lane, bar) -> "#rrggbb"
// -> a THREE.Mesh (null when no bar lands on a trace)
// width, gap: the lanes' size in pixels; base: pixels to leave first (other lanes); clear: metres to leave first (a tube's radius, #5776);
// tube: that tube's uniforms (tubeUniformsFor), whose pixel floor and cap are followed as they change (#5814)
export function traceBarsMesh(bars, lookOf, colourOf, { opacity = 1, width = BAR_PX, gap = BAR_GAP_PX, base = 0, clear = 0, tube = null } = {}) {
  const n = bars.length;
  if (!n) return null;
  const mid = new Float32Array(n * 3), dir = new Float32Array(n * 3), bar = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const c = new THREE.Color(), cols = new Map();
  let k = 0;
  const kept = []; // TASKS.csv #4298 — the bars that landed on a trace, in instance order (a click names one)
  for (const b of bars) {
    const look = lookOf(b.hole_id);
    const a = look?.at(b.from), z = look?.at(b.to);
    if (!a || !z) continue;
    let dx = z.x - a.x, dy = z.y - a.y, dz = z.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    if (!(len > 1e-6)) continue;
    dx /= len; dy /= len; dz /= len;
    mid.set([(a.x + z.x) / 2, (a.y + z.y) / 2, (a.z + z.z) / 2], k * 3);
    dir.set([dx, dy, dz], k * 3);
    bar.set([len, b.lane, b.f], k * 3);
    const hex = colourOf(b.lane, b);
    if (!cols.has(hex)) { c.set(hex); cols.set(hex, [c.r, c.g, c.b]); }
    col.set(cols.get(hex), k * 3);
    kept.push(b);
    k++;
  }
  if (!k) return null;
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad().index;
  g.setAttribute("position", quad().getAttribute("position"));
  g.setAttribute("aMid", new THREE.InstancedBufferAttribute(mid.subarray(0, k * 3), 3));
  g.setAttribute("aDir", new THREE.InstancedBufferAttribute(dir.subarray(0, k * 3), 3));
  g.setAttribute("aBar", new THREE.InstancedBufferAttribute(bar.subarray(0, k * 3), 3));
  g.setAttribute("aColour", new THREE.InstancedBufferAttribute(col.subarray(0, k * 3), 3));
  g.instanceCount = k;
  const m = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, opacity /* #5823: what 'Dim others' lowers; the shader reads uOpacity */, transparent: opacity < 1, side: THREE.DoubleSide, depthWrite: opacity >= 1, clipping: true /* #5812 */,
    uniforms: { uViewportH: COLLAR_MARKER_UNIFORMS.uViewportH, uBarPx: { value: width }, uGapPx: { value: gap }, uBasePx: { value: base }, uClearM: { value: clear }, uTubeMinPx: tube?.uTubeMinPx || { value: 0 }, uTubeMaxPx: tube?.uTubeMaxPx || { value: 1e9 }, uOpacity: { value: opacity } },
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false; // placed in the shader: the geometry's own bounds say nothing
  mesh.raycast = () => {}; // not picked: its quad sits at the origin until the shader places it
  mesh.userData.traceBars = k;
  mesh.userData.barPick = { n: k, mid: mid.subarray(0, k * 3), dir: dir.subarray(0, k * 3), bar: bar.subarray(0, k * 3), bars: kept, width, gap, base, clear, tube }; // #4298 — what barPick.js places on screen
  return mesh;
}
// TASKS.csv #5823 — the bars of some holes on their own, for the highlight (holeHighlightScene.js): the same places and colours, drawn with
// `material`. inSet(hole_id) -> true for a hole wanted. null when none of its bars are here
export function traceBarsOf(mesh, inSet, material) {
  const at = [];
  mesh.userData.barPick.bars.forEach((b, i) => { if (inSet(b.hole_id)) at.push(i); });
  if (!at.length) return null;
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad().index;
  g.setAttribute("position", quad().getAttribute("position"));
  for (const name of ["aMid", "aDir", "aBar", "aColour"]) {
    const from = mesh.geometry.getAttribute(name).array, to = new Float32Array(at.length * 3);
    at.forEach((i, k) => { for (let j = 0; j < 3; j++) to[k * 3 + j] = from[i * 3 + j]; });
    g.setAttribute(name, new THREE.InstancedBufferAttribute(to, 3));
  }
  g.instanceCount = at.length;
  const out = new THREE.Mesh(g, material);
  out.frustumCulled = false;
  out.raycast = () => {};
  return out;
}
export const disposeTraceBars = (mesh) => { if (!mesh) return; mesh.geometry?.dispose?.(); mesh.material?.dispose?.(); };
