// TASKS.csv #4319 — the highlighted holes of the 3D view: the list (saved with the project, ViewerModule's ui state), "Dim others", and the
// overlay kept in step with them (holeHighlightScene.js, loaded on the first highlight). `refresh` is called after every rebuild of the
// drillhole layers (applyHoleVisibility) and when what the overlay copies changes; calls in one task are coalesced into one sync.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { withHighlight } from "../../lib/holeHighlight.js";

// TASKS.csv #5296 phase 2 — the handles of the 3D view the core-photo marks (CorePhotosHost, corePhotoMarks3d.js) draw into; set by the hook below, which already receives them
export const holeView = {};

export function useHoleHighlight({ sceneRef, layerGroupsRef, tracesRef, visibleHolesRef, lastActivityRef, deps = [] }) {
  const [highlighted, setHighlighted] = useState([]);
  const [dimOthers, setDimOthers] = useState(true);
  const live = useRef({ highlighted, dimOthers });
  Object.assign(holeView, { sceneRef, tracesRef, visibleHolesRef, lastActivityRef });
  live.current = { highlighted, dimOthers };
  const modRef = useRef(null), overlayRef = useRef(null), queued = useRef(false);
  const sync = useCallback(() => {
    const root = sceneRef.current?.getObjectByName("root"), { highlighted: ids, dimOthers: dim } = live.current;
    if (!root || (!ids.length && !overlayRef.current)) return; // nothing to draw, nothing to take away
    const run = (m) => {
      overlayRef.current = m.syncHighlight(root, layerGroupsRef.current || {}, tracesRef.current || [], live.current.highlighted, { dim, visibleHoles: visibleHolesRef.current || {}, prev: overlayRef.current });
      if (lastActivityRef) lastActivityRef.current = Date.now(); // wake the render loop
    };
    if (modRef.current) run(modRef.current);
    else import("./holeHighlightScene.js").then((m) => { modRef.current = m; run(m); }).catch(() => {});
  }, [sceneRef, layerGroupsRef, tracesRef, visibleHolesRef, lastActivityRef]);
  const refresh = useCallback(() => {
    if (queued.current) return;
    queued.current = true;
    Promise.resolve().then(() => { queued.current = false; sync(); });
  }, [sync]);
  useEffect(() => { refresh(); }, [highlighted, dimOthers, refresh, ...deps]);
  const tick = useCallback((camera, width, height) => { const o = overlayRef.current; if (o?.parent && modRef.current) modRef.current.tickHighlight(o, layerGroupsRef.current, camera, width, height); }, [layerGroupsRef]);
  // ids: one or many; on: true / false, or undefined to flip by the first
  const highlight = useCallback((ids, on) => setHighlighted((cur) => withHighlight(cur, ids, on)), []);
  const lit = useMemo(() => new Set(highlighted.map(String)), [highlighted]);
  return { highlighted, lit, setHighlighted, dimOthers, setDimOthers, highlight, refresh, tick };
}
