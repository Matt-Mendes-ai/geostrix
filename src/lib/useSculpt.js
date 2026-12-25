// TASKS.csv #145 — MANUAL SURFACE EDITING / SCULPTING: the interaction layer.
//
// All of the maths lives in sculpt.js (three.js-free, verified in bare Node against analytic ground
// truth). This hook is only the wiring: picking a point on a real surface with the real camera,
// previewing the edit live, committing it, and undoing it.
//
// It lives in its own file rather than inside ViewerModule.jsx for the obvious reason (that file is
// already ~380 KB) and one less obvious one: ViewerModule is under concurrent edit by other work, so
// a self-contained hook plus a component keeps this feature's footprint in the shared file down to a
// handful of lines instead of a large new region.
//
// ---------------------------------------------------------------------------------------------
// WHY CLICK-THEN-OFFSET, NOT CLICK-AND-DRAG.
//
// The obvious sculpt gesture is drag-on-the-mesh. It was deliberately not built, for two reasons:
//   1. ViewerModule implements its own orbit/pan on pointerdown/pointermove over the same canvas. A
//      drag-to-sculpt mode has to fight that, and the failure mode is the surface lurching while the
//      camera also spins — the exact "looks right in code, wrong against a real camera" trap.
//   2. It is worse for the actual job. A geologist correcting a contact knows the number: "this
//      hanging wall is about 4 m too shallow here." A numeric offset with a numeric radius is
//      reproducible, is recordable in provenance as an exact quantity, and can be typed again on a
//      neighbouring patch to match. A mouse drag is none of those things.
// So: click the surface to place the brush, then set radius and offset as numbers, watching the live
// preview, then Apply. The camera is never touched.
//
// ---------------------------------------------------------------------------------------------
// COORDINATE FRAME. Everything here works in SCENE space — the frame the meshes are already in, the
// frame the raycaster returns hits in, and (being a rigid motion away from project coordinates) a
// frame where one unit is one metre. The existing world<->scene convention is used unchanged and only
// for DISPLAY of the anchor position (world = [sx + ox, oy - sz, sy + oz], the same inverse
// meshExport.js's sceneVertsToWorld and the #52 hydration effect both use). No new transform is
// invented here.
import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";

// TASKS.csv #3159, #5671 — the maths (sculpt.js) and everything an edit runs (sculptActions.js) load when sculpt mode starts, not with the app
let actions = null;
const load = () => (actions ? Promise.resolve(actions) : import("./sculptActions.js").then((m) => (actions = m)));

const DEFAULT_RADIUS = 25; // metres — a sensible starting brush for a drillhole-scale contact

export function useSculpt({ surfaces, meshesRef, groupRef, mountRef, cameraRef, originRef, setImplicitSurfaces, setNotices, onGeometryEdited }) {
  const [targetId, setTargetId] = useState(null);
  const [radius, setRadiusState] = useState(DEFAULT_RADIUS);
  const [offset, setOffsetState] = useState(0);
  const [axis, setAxisState] = useState("normal"); // "normal" | "vertical"
  // Everything the UI needs to render, kept as state; everything the maths needs, kept in a ref (typed
  // arrays and a BVH-sized brush have no business triggering React renders).
  const [anchorInfo, setAnchorInfo] = useState(null);
  const [historyDepth, setHistoryDepth] = useState(0);
  const anchorRef = useRef(null);
  const historyRef = useRef({}); // surfaceId -> [{record, }]
  const markerRef = useRef(null);
  const raycasterRef = useRef(new THREE.Raycaster());

  const notify = useCallback((msg) => setNotices?.((p) => [...p, msg]), [setNotices]);
  const live = useRef(null); // what the actions read: this render's state, the setters and the refs
  live.current = { targetId, radius, offset, axis, setTargetId, setRadiusState, setOffsetState, setAxisState, setAnchorInfo, setHistoryDepth, anchorRef, historyRef, markerRef, raycasterRef,
    surfaces, meshesRef, groupRef, mountRef, cameraRef, originRef, setImplicitSurfaces, onGeometryEdited, notify };
  // an action by name: at once when loaded, else when it is; a failure to load shows as an error (#739)
  const [run] = useState(() => Object.fromEntries(["begin", "end", "handleViewClick", "setRadius", "setOffset", "setAxis", "apply", "cancelAnchor", "undo"].map((name) => [name, (...args) => {
    if (actions) actions[name](live.current, ...args); else load().then((m) => m[name](live.current, ...args), (err) => live.current.notify(err));
  }])));

  // BUG FOUND IN LIVE TESTING, not by reading the code. The surface being sculpted was removed from
  // the scene while sculpt mode was on (in that session, by a hot reload wiping the surface list; a
  // user pressing the row's X does exactly the same thing). `targetId` then pointed at a surface that
  // no longer existed, and because the "Sculpt this surface" button is disabled while ANY surface is
  // being sculpted, every remaining surface's button was greyed out — with no visible sculpt panel
  // anywhere to press "done" in. A dead-end state with no way out except reloading the app.
  //
  // Deliberately not solved by hooking removeImplicitSurface: this covers every way a surface can
  // stop existing (removal, a project being opened, a hot reload, a failed hydration), not just the
  // one button.
  useEffect(() => {
    if (!targetId || !surfaces || surfaces.some((s) => s.id === targetId)) return;
    actions?.dropTarget(live.current); // sculpt mode is on, so the actions are loaded
  }, [targetId, surfaces]);

  return {
    ...run, targetId, radius, offset, axis, anchorInfo, historyDepth,
    handleViewClick: (e) => { if (targetId) run.handleViewClick(e); }, // every click in the view comes here
  };
}
