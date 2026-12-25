// TASKS.csv #2623 (review #2325, WA uranium) — collar markers: never stretched by the vertical exaggeration, and never smaller than a
// few pixels on screen (430 collars were under a pixel at Fit). Done in the vertex shader, so no marker is rescaled in the scene: its
// matrixWorld, the pick index (#304) and Identify keep the true 3.2 m sphere (a click must land on that sphere to pick it; the floor only
// draws it bigger). The view matrix exaggerates y about the orbit target (modules/viewer/verticalExaggeration.js): dividing the local y
// by VE before the model / instance matrix gives back a round marker at its exaggerated place. One set of uniforms for every marker
// material: changing VE or the canvas height costs no recompile.
export const COLLAR_MARKER_UNIFORMS = { uVE: { value: 1 }, uMinPx: { value: 2.5 }, uSpacingM: { value: 0 }, uMaxM: { value: 0 }, uViewportH: { value: 800 } };

const DECL = "uniform float uVE;\nuniform float uMinPx;\nuniform float uSpacingM;\nuniform float uMaxM;\nuniform float uViewportH;\n";
const BODY = `
#ifdef USE_INSTANCING
  mat4 gsInst = instanceMatrix;
#else
  mat4 gsInst = mat4(1.0);
#endif
vec3 gsLocal = transformed; gsLocal.y /= max(uVE, 1.0);
vec4 gsCentre = modelViewMatrix * gsInst * vec4(0.0, 0.0, 0.0, 1.0);
float gsR = length((modelMatrix * gsInst * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
float gsD = projectionMatrix[3][3] == 1.0 ? 1.0 : max(1e-6, -gsCentre.z); // #3855: an orthographic camera has no depth in its scale
float gsPx = gsR * projectionMatrix[1][1] * 0.5 * uViewportH / gsD;
float gsMin = uSpacingM > 0.0 ? min(uMinPx, max(1.2, 0.3 * uSpacingM * projectionMatrix[1][1] * 0.5 * uViewportH / gsD)) : uMinPx; // #5706: smaller where collars crowd on screen
float gsK = max(1.0, gsMin / max(1e-6, gsPx));
if (uMaxM > 0.0 && gsR * gsK > uMaxM) gsK = max(uMaxM / gsR, gsMin / max(1e-6, gsPx)); // #5706: close up, no wider than the hole's tube by much
vec4 mvPosition = modelViewMatrix * gsInst * vec4(gsLocal * gsK, 1.0);
gl_Position = projectionMatrix * mvPosition;
`;

// TASKS.csv #3855 (Scottie Gold review, Layout) — a Layout viewport at a fixed scale drew the collar markers as nested rings kilometres wide when the 3D
// View was zoomed in at the refresh. The capture renders through an ORTHOGRAPHIC camera placed at the live view's distance; the floor divided the
// marker's size by that distance as for a perspective camera, so a 1 : 50,000 frame taken from 100 m out read every marker hundreds of times too
// small and blew it up past the near plane, which cut each sphere into a ring. An orthographic projection (projectionMatrix[3][3] == 1) has no depth
// in its scale, as the tubes' shader already knew (tubeShader.js). The factor the shader applies, for the test: radiusM at depth (null: orthographic).
export function collarMarkerFactor(radiusM, depth, proj11, viewportH, minPx = COLLAR_MARKER_UNIFORMS.uMinPx.value, spacingM = 0, maxM = 0) {
  const perM = (proj11 * 0.5 * viewportH) / (depth == null ? 1 : Math.max(1e-6, depth));
  const min = spacingM > 0 ? Math.min(minPx, Math.max(1.2, 0.3 * spacingM * perM)) : minPx; // #5706
  const floor = min / Math.max(1e-6, radiusM * perM), k = Math.max(1, floor);
  return maxM > 0 && radiusM * k > maxM ? Math.max(maxM / radiusM, floor) : k;
}
// #3855 — the capture's own frame height for the pixel floors (markers and tubes) while fn renders, then the live one back
export function withMarkerViewport(heightPx, fn) {
  const u = COLLAR_MARKER_UNIFORMS.uViewportH, live = u.value;
  if (heightPx > 0) u.value = heightPx;
  try { return fn(); } finally { u.value = live; }
}

// the vertex shader with the marker's projection (exported for the test)
export function collarMarkerVertex(src) {
  if (!src.includes("#include <project_vertex>")) return src;
  return DECL + src.replace("#include <project_vertex>", BODY);
}

// marks a material as a collar marker's and gives it the shader; idempotent. A clone keeps the flag in userData (the layer batch clones
// the marker's material, layerBatches.js) and calls this again.
// TASKS.csv #5706 — userData.ringed: the middle of the marker (the part facing the view) is paper, the rim its own colour
// The direction comes from the vertex position, not its normal: light drawing's marker is a 20-triangle solid whose flat normals painted whole
// faces dark; interpolated positions give the same round disc on it as on the sphere.
export const ringedVertex = (src) => `varying vec3 gsN;\nvarying vec3 gsV;\nvarying float gsRim;\n${src.replace("#include <fog_vertex>", "#include <fog_vertex>\n  gsN = normalMatrix * position;\n  gsV = -mvPosition.xyz;\n  gsRim = mix(0.75, 0.6, smoothstep(5.0, 12.0, gsPx * gsK));") /* not project_vertex: collarMarkerVertex has replaced it */}`;
export const ringedFragment = (src) => `varying vec3 gsN;\nvarying vec3 gsV;\nvarying float gsRim;\n${src.replace("#include <opaque_fragment>", "outgoingLight = mix(outgoingLight, vec3(dot(diffuseColor.rgb, vec3(0.333)) < 0.3 ? 1.0 : 0.01), smoothstep(gsRim - 0.05, gsRim + 0.05, dot(normalize(gsN), normalize(gsV))));\n#include <opaque_fragment>")}`;
const onBeforeCompile = function (sh) {
  Object.assign(sh.uniforms, COLLAR_MARKER_UNIFORMS);
  sh.vertexShader = collarMarkerVertex(sh.vertexShader);
  if (this?.userData?.ringed) { sh.vertexShader = ringedVertex(sh.vertexShader); sh.fragmentShader = ringedFragment(sh.fragmentShader); }
};
const cacheKey = function () { return this?.userData?.ringed ? "gs-collar-ring" : "gs-collar-marker"; };
export function collarMarkerMaterial(material) {
  if (!material || material.onBeforeCompile === onBeforeCompile) return material;
  material.userData.collarMarker = true;
  material.onBeforeCompile = onBeforeCompile;
  material.customProgramCacheKey = cacheKey;
  material.needsUpdate = true;
  return material;
}
