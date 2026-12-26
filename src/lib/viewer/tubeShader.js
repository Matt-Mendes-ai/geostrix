// TASKS.csv #3643 (Fireweed rehearsal #3572 (3), Macpass) — interval tubes (lithology, alteration, veins, density, a log drawn as intervals…)
// keep a radius in METRES in their instance matrix, so from a few kilometres out a 0.8 m tube is under a pixel and the layer is simply
// missing, while the hole's trace and its neighbours (fixed width) stay. Done in the vertex shader, as the collar markers' floor is
// (collarMarkerShader.js, #2623): the cross-section of each tube vertex is widened about the tube's axis so the tube is never thinner than
// uTubeMinPx pixels (and, only when a cap is set, never wider than uTubeMaxPx). Nothing is rescaled in the scene: the instance matrices,
// the pick index (#304) and Identify keep the true metres; the floor only draws the tube wider. Depth is the vertex's own, so a long tube
// keeps one width on screen along its length. The viewport height is the collar markers' uniform (one source, kept by ViewportFigureOverlay).
import { COLLAR_MARKER_UNIFORMS } from "./collarMarkerShader.js";
import { isLight } from "./lightDrawing.js"; // #5803

// uTubeBaseR (TASKS.csv #3942): a layer drawn with Width by keeps its base radius here (metres; 0: none), so the floor / cap / fixed width size the base
// and each tube keeps its factor (its instance radius / the base); without it every tube is sized on its own, as before
export const TUBE_UNIFORMS = { uTubeMinPx: { value: 1.5 }, uTubeMaxPx: { value: 1e9 }, uTubeBaseR: { value: 0 }, uViewportH: COLLAR_MARKER_UNIFORMS.uViewportH };

const DECL = "uniform float uTubeMinPx;\nuniform float uTubeMaxPx;\nuniform float uTubeBaseR;\nuniform float uViewportH;\n";
const BODY = `
#ifdef USE_INSTANCING
  mat4 gsInst = instanceMatrix;
#else
  mat4 gsInst = mat4(1.0);
#endif
float gsR = length((modelMatrix * gsInst * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
vec4 gsMv0 = modelViewMatrix * gsInst * vec4(transformed, 1.0);
float gsD = projectionMatrix[3][3] == 1.0 ? 1.0 : max(1e-6, -gsMv0.z);
float gsW = uTubeBaseR > 0.0 ? max(1e-3, length((gsInst * vec4(1.0, 0.0, 0.0, 0.0)).xyz) / uTubeBaseR) : 1.0;
float gsPx = gsR * projectionMatrix[1][1] * 0.5 * uViewportH / gsD / gsW;
float gsK = gsPx > 1e-9 ? clamp(uTubeMinPx / gsPx, 1.0, 1e4) : 1.0;
if (gsPx > uTubeMaxPx) gsK = uTubeMaxPx / gsPx;
if (gsW != 1.0 && uTubeMinPx > 0.0 && gsPx * gsW * gsK < 1.0 && gsPx > 1e-9) gsK = 1.0 / (gsPx * gsW);
vec3 gsLocal = transformed; gsLocal.xz *= gsK;
vec4 mvPosition = modelViewMatrix * gsInst * vec4(gsLocal, 1.0);
gl_Position = projectionMatrix * mvPosition;
`;

// the vertex shader with the tube's projection (exported for the test)
export function tubeVertex(src) {
  if (!src.includes("#include <project_vertex>")) return src;
  return DECL + src.replace("#include <project_vertex>", BODY);
}

// the factor the shader applies to a tube's cross-section: radiusM metres at depth (view-space distance; null: orthographic), a camera
// whose projectionMatrix[1][1] is proj11 (1 / tan(fov / 2)), a viewport viewportH pixels high. Same arithmetic as the shader (tested).
// w (#3942): the tube's Width by factor (its radius / the layer's base radius); the floor and cap then apply to the base, a thin one never under a pixel
export function tubeFactor(radiusM, depth, proj11, viewportH, minPx = TUBE_UNIFORMS.uTubeMinPx.value, maxPx = TUBE_UNIFORMS.uTubeMaxPx.value, w = 1) {
  const px = (radiusM * proj11 * 0.5 * viewportH) / (depth == null ? 1 : Math.max(1e-6, depth)) / w;
  let k = px > 1e-9 ? Math.min(1e4, Math.max(1, minPx / px)) : 1;
  if (px > maxPx) k = maxPx / px;
  if (w !== 1 && minPx > 0 && px * w * k < 1 && px > 1e-9) k = 1 / (px * w);
  return k;
}

// TASKS.csv #3668 (follow-up of #3643) — the tube size choice, kept with the view (figureOverlay.tubeSize { mode, px }): 'auto' = never thinner than DEFAULT_TUBE_MIN_PX (the
// look since #3643); 'true' = the true radius in metres, however thin it draws far out; 'atLeast' = never thinner than px pixels; 'fixed' = exactly px pixels wide at any distance.
// -> { min, max } for the uniforms (px)
export const DEFAULT_TUBE_MIN_PX = 1.5;
export function tubeSizeUniforms(setting) {
  const mode = setting?.mode, px = Number(setting?.px);
  if (mode === "true") return { min: 0, max: 1e9 };
  if (mode === "atLeast" && px > 0) return { min: px, max: 1e9 };
  if (mode === "fixed" && px > 0) return { min: px, max: px };
  return { min: DEFAULT_TUBE_MIN_PX, max: 1e9 };
}

// the prototypes an interval tube is drawn with (protos.js: the 6- and 16-sided cylinders, the square prism, the crossed ribbons of light drawing)
const TUBE_KEYS = new Set(["cyl6", "cyl16", "prism4", "prism4o", "cross"]);
// TASKS.csv #3990 — a Mineralization slice's wedge ('wedge<span>', 'wedgeL<span>': lib/viewer/mineralSlices3d.js) is a tube piece too: the same pixel
// floor about the trace, the same pick near its axis
const WEDGE_KEY = /^wedgeL?\d+$/;
export const isTubeProto = (geometry) => { const k = geometry?.userData?.protoKey; return TUBE_KEYS.has(k) || (typeof k === "string" && WEDGE_KEY.test(k)); };

// TASKS.csv #3876 (#3668's open point: the choice PER HOLE LAYER) — each layer's tube materials get that layer's own pair of uniforms (three.js compiles
// one program for them all, the uniforms are each material's), set from the view's setting: figureOverlay.tubeSize { mode, px, byLayer: { [layer
// key]: { mode, px } } }; a layer without its own choice follows the one for all. A material with no layer uses TUBE_UNIFORMS (the one for all).
const LAYER_UNIFORMS = new Map();
let lastSetting = null;
const OVER = new Map(); // TASKS.csv #5775 — a layer drawn over another's tubes: where both are drawn at the pixel floor (or a fixed width) it stays that much wider
const valuesFor = (layer) => { const v = tubeSizeUniforms(lastSetting?.byLayer?.[layer] || lastSetting), k = OVER.get(layer); return k ? { min: v.min * k, max: v.max * k } : v; };
export function setTubeOver(layer, k) { if (OVER.get(layer) === k) return; OVER.set(layer, k); const u = LAYER_UNIFORMS.get(layer); if (u) { const v = valuesFor(layer); u.uTubeMinPx.value = v.min; u.uTubeMaxPx.value = v.max; } }
export function tubeUniformsFor(layer) {
  if (!layer) return TUBE_UNIFORMS;
  let u = LAYER_UNIFORMS.get(layer);
  if (!u) { const v = valuesFor(layer); u = { uTubeMinPx: { value: v.min }, uTubeMaxPx: { value: v.max }, uTubeBaseR: { value: 0 }, uViewportH: COLLAR_MARKER_UNIFORMS.uViewportH }; LAYER_UNIFORMS.set(layer, u); }
  return u;
}
// TASKS.csv #3942 — a layer's base radius while it is drawn with Width by (0: none); set by the scene build
export function setTubeBaseRadius(layer, r) { const u = tubeUniformsFor(layer); u.uTubeBaseR.value = r > 0 ? r : 0; }
// the view's setting into every layer's uniforms (and the one for all)
export function setTubeSizes(setting) {
  lastSetting = setting || null;
  const all = tubeSizeUniforms(setting);
  TUBE_UNIFORMS.uTubeMinPx.value = all.min; TUBE_UNIFORMS.uTubeMaxPx.value = all.max;
  for (const [k, u] of LAYER_UNIFORMS) { const v = valuesFor(k); u.uTubeMinPx.value = v.min; u.uTubeMaxPx.value = v.max; }
}

// TASKS.csv #5803 — a soft shine: a pale line of light along each tube, so a hole looks round. The light's direction (view space, up and to the left)
// is first turned square to the tube's own axis: a plain highlight vanishes on a hole that points toward or away from the camera. It fades out on a
// tube of a few pixels (radius 6 px down to 2), where it would only wash out the colour. The axis is a direction along the hole, not a normal: with
// vertical exaggeration only the model-view matrix turns it as the hole is drawn (#5824). Not in light drawing (a software renderer pays per pixel).
const SHINE_DECL = "varying vec3 vShineAxis;\nvarying float vShine;\n";
export const shineVertex = (src) => SHINE_DECL + src.replace("gl_Position = projectionMatrix * mvPosition;", (m) => m + "\nvShineAxis = mat3(modelViewMatrix) * mat3(gsInst)[1];\nvShine = 0.28 * smoothstep(2.0, 6.0, gsPx * gsW * gsK);");
export const shineFragment = (src) => SHINE_DECL + src.replace("#include <opaque_fragment>", (m) => `vec3 gsA = normalize(vShineAxis), gsL = vec3(-0.302, 0.302, 0.904);
gsL -= gsA * dot(gsL, gsA);
outgoingLight = mix(outgoingLight, vec3(1.0), vShine * pow(max(dot(normalize(normal), gsL / max(length(gsL), 0.001)), 0.0), 30.0));
${m}`);

// `this`: the material being compiled (three.js calls material.onBeforeCompile(shader, renderer))
function onBeforeCompile(sh) { Object.assign(sh.uniforms, tubeUniformsFor(this?.userData?.tubeLayer)); sh.vertexShader = tubeVertex(sh.vertexShader);
  if (!isLight() && sh.fragmentShader) { sh.vertexShader = shineVertex(sh.vertexShader); sh.fragmentShader = shineFragment(sh.fragmentShader); } // #5803
}
const cacheKey = () => (isLight() ? "gs-tube-px" : "gs-tube-px-shine");
// gives a batch's material the shader; idempotent. layer (#3876): the hole layer whose uniforms it uses (its group's name)
export function pixelTubeMaterial(material, layer = null) {
  if (material && layer) material.userData.tubeLayer = layer;
  if (!material || material.onBeforeCompile === onBeforeCompile) return material;
  material.userData.pixelTube = true;
  material.onBeforeCompile = onBeforeCompile;
  material.customProgramCacheKey = cacheKey;
  material.needsUpdate = true;
  return material;
}
