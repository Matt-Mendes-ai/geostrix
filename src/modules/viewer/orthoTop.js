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

// TASKS.csv #4313 (re-test of #3838) — the flat map view was sized at the TARGET's depth. 'Zoom to' a hole puts the target down the hole (RL ~748 on the
// re-test project, the ground ~60 m higher), so the ground drawn in the flat view was a fifth larger than the perspective view had shown it: a point read
// on the status bar before Interpret / Measure opened was 24-28 m (75-90 px) from where the same pixel clicked in the flat view, and a measured
// 128 m read 155 m. The flat view now matches the perspective view AT THE GROUND under the view centre: its metres per pixel are the perspective
// camera's at the ground's distance, and its centre is where the perspective camera's centre ray meets the ground. Ground features (the map,
// collars, bare ground) stay under the same pixels when the view switches; what is far above or below the ground (a hole at depth) moves, as
// in any map. groundY: the ground's scene y under the target (the terrain, else the surface a bare-ground click lands on); null: the target's own.
const CENTRE = new THREE.Vector3();
export function orthoGroundFrame(persp, cs, groundY = null) {
  const camY = persp.position.y, dy = camY - cs.target.y;
  if (!Number.isFinite(groundY) || !(camY - groundY > 0.1) || !(dy > 0.1)) return { halfH: orthoHalfHeight(cs.radius, persp.fov), cx: cs.target.x, cz: cs.target.z };
  const k = (groundY - cs.target.y) / -dy; // the centre ray is target + (target - camera) * k; k < 0 (towards the camera) when the ground is above the target
  const cx = cs.target.x + (cs.target.x - persp.position.x) * k, cz = cs.target.z + (cs.target.z - persp.position.z) * k;
  const dist = Math.hypot(persp.position.x - cx, camY - groundY, persp.position.z - cz);
  return { halfH: orthoHalfHeight(dist, persp.fov), cx, cz };
}

// ortho: a THREE.OrthographicCamera; persp: the live perspective camera (its fov, aspect and position); cs: camState.current; groundY: see orthoGroundFrame
export function syncOrthoTop(ortho, persp, cs, groundY = null) {
  const g = orthoGroundFrame(persp, cs, groundY), halfH = g.halfH, halfW = halfH * (persp.aspect > 0 ? persp.aspect : 1);
  ortho.left = -halfW; ortho.right = halfW; ortho.top = halfH; ortho.bottom = -halfH;
  ortho.near = 0.1; ortho.far = cs.radius + DEPTH_BELOW_M;
  ortho.position.set(g.cx, cs.target.y + cs.radius, g.cz);
  ortho.up.set(-Math.sin(cs.theta), 0, -Math.cos(cs.theta)); // screen-up away from the camera's azimuth, as the live Top view has it
  ortho.lookAt(CENTRE.set(g.cx, cs.target.y, g.cz));
  ortho.fov = persp.fov; // read by the hit tolerances written for the perspective camera (identify.js): the same metres per pixel at the target
  ortho.updateProjectionMatrix();
  ortho.updateMatrixWorld(true);
  return ortho;
}

// One controller per view. setTool(on): a drawing tool started or stopped; update(): after every camera move or resize (updateCamera).
// camera(): the camera to render, pick and project with. onChange(on): the view entered or left the flat map view.
// groundYAt(cs) (#4313): the ground's scene y under the target, or null
export function createOrthoTop(persp, camStateRef, onChange = null, groundYAt = null) {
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
      if (on) syncOrthoTop(ortho, persp, cs, groundYAt ? groundYAt(cs) : null); // #4313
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
