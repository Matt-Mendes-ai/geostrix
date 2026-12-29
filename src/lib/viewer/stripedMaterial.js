// TASKS.csv #5877 — the stripes in the 3D View (lib/stripes.js): drawn in the shader, across the screen, so they cost no triangle and no texture and keep
// their width at any zoom. A striped cell's colour carries its mark: its red is stored as -1 - red, which no colour has.
import { GREY, STRIPE } from "../stripes.js";
import { srgbToLinear } from "../voxelFaces.js";

export const striped = (red) => -1 - red; // linear red, 0-1; its own inverse
const scale = { value: 1 }; // screen px in a CSS px: a picture drawn at three times the size has stripes three times as wide, so it looks as the view does
const grey = srgbToLinear(GREY / 255).toFixed(4), step = (STRIPE.step * Math.SQRT2).toFixed(3), wide = (STRIPE.step * Math.SQRT2 * (1 - STRIPE.grey)).toFixed(3);
const LINE = `mod(gl_FragCoord.x - gl_FragCoord.y, ${step} * stripeScale) > ${wide} * stripeScale`; // rising to the right, as on paper: gl's y runs up
const COLOUR = `{ vec3 own = vColor.rgb; if (own.r < -0.5) { own.r = -1.0 - own.r; if (${LINE}) own = vec3(${grey}); } diffuseColor.rgb *= own; }`;
const IMAGE = `#include <map_fragment>
  if (sampledDiffuseColor.a < 0.998 && ${LINE}) diffuseColor.rgb = vec3(${grey});`; // the slice's picture: a striped texel is 254 opaque, not 255

export function stripeMaterial(mesh, { image = false } = {}) {
  mesh.material.onBeforeCompile = (s) => { s.uniforms.stripeScale = scale; s.fragmentShader = `uniform float stripeScale;\n${s.fragmentShader.replace(image ? "#include <map_fragment>" : "#include <color_fragment>", image ? IMAGE : COLOUR)}`; };
  mesh.material.customProgramCacheKey = () => (image ? "stripes-image" : "stripes");
  const before = mesh.onBeforeRender;
  mesh.onBeforeRender = (renderer, ...rest) => { scale.value = renderer.getPixelRatio(); before.call(mesh, renderer, ...rest); };
}
