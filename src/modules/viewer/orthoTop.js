// TASKS.csv #4262 (the perspective-picking family: #3838, #3839, #4171, #4173, #4236) — an orthographic Top view while a drawing tool is on.
// In a perspective view a click lands where the ray meets something at its own depth, so a raised object (a hole label, a collar marker, a
// terrain bump) is met before the ground under the cursor and a corner lands off the click. Looking straight down through an orthographic
// camera every ray is vertical: the point under the cursor is the point at that easting and northing.
//
// The orbit state (camState: theta, phi, radius, target) stays the one source of truth. The orthographic camera is derived from it: straight
// above the target at the orbit radius (so distances from the camera read as the perspective camera's do at Top), screen-up where the live
// Top view had it, and a frustum whose height is what the perspective camera shows at the target distance (radius * tan(fov / 2)). Zoom stays
// the radius, so switching back to perspective keeps the framing exactly. The capture's own true-scale camera (#69 / #981) is built the same
// way. No vertical exaggeration: from straight above it changes nothing in plan, and the capture's orthographic camera has none either.
import * as THREE from "three";

export const TOP_PHI = 0.0205; // the live Top view sits at phi = 0.02 rad for the orbit controls (#981)
export const atTop = (cs) => !!cs && Number.isFinite(cs.phi) && cs.phi <= TOP_PHI;
export const orthoHalfHeight = (radius, fovDeg) => radius * Math.tan(((Number(fovDeg) || 45) * Math.PI) / 360);
// below the target the frustum reaches this far: the deepest holes and models, exaggerated, with millimetre depth steps (depth is linear)
const DEPTH_BELOW_M = 30000;

// ortho: a THREE.OrthographicCamera; persp: the live perspective camera (its fov and aspect); cs: camState.current
export function syncOrthoTop(ortho, persp, cs) {
  const halfH = orthoHalfHeight(cs.radius, persp.fov), halfW = halfH * (persp.aspect > 0 ? persp.aspect : 1);
  ortho.left = -halfW; ortho.right = halfW; ortho.top = halfH; ortho.bottom = -halfH;
  ortho.near = 0.1; ortho.far = cs.radius + DEPTH_BELOW_M;
  ortho.position.set(cs.target.x, cs.target.y + cs.radius, cs.target.z);
  ortho.up.set(-Math.sin(cs.theta), 0, -Math.cos(cs.theta)); // screen-up away from the camera's azimuth, as the live Top view has it
  ortho.lookAt(cs.target);
  ortho.fov = persp.fov; // read by the hit tolerances written for the perspective camera (identify.js): the same metres per pixel at the target
  ortho.updateProjectionMatrix();
  ortho.updateMatrixWorld(true);
  return ortho;
}

// One controller per view. setTool(on): a drawing tool started or stopped; update(): after every camera move or resize (updateCamera).
// camera(): the camera to render, pick and project with. onChange(on): the view entered or left the flat map view.
export function createOrthoTop(persp, camStateRef, onChange = null) {
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  ortho.userData.orthoTop = true;
  let tool = false, on = false;
  const ctl = {
    ortho,
    get on() { return on; },
    get tool() { return tool; },
    setTool(v) { tool = !!v; return ctl.update(); },
    update() {
      const cs = camStateRef.current, was = on;
      on = tool && atTop(cs);
      if (on) syncOrthoTop(ortho, persp, cs);
      if (on !== was && onChange) onChange(on);
      return on;
    },
    camera: () => (on ? ortho : persp),
  };
  return ctl;
}

// A ref-shaped handle ({ current }) on the camera to project with, for the code that takes a camera ref (identify, mesh select, the
// sculpt tool, the design panes): the flat map camera while it is on, else the live perspective one.
export const activeCameraHandle = (cameraRef, orthoTopRef) => ({ get current() { return orthoTopRef.current?.camera() || cameraRef.current; } });

// The orbit drag while the flat map view holds: the map turns (theta) but never tilts out of Top
export const holdTopPhi = (ctl, phi, next) => (ctl?.on ? phi : next);
