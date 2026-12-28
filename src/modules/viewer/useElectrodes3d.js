// TASKS.csv #5984 — the electrodes of the 3D DC / IP models that are on, in the 3D view. The drawing (lib/viewer/electrodes3d.js) is loaded with the first such model: nothing of it is in
// the startup chunk. refresh: the block models' own other inputs (the scene's origin may have moved)
import { useEffect, useRef } from "react";

export function useElectrodes3d({ groupRef, originRef, activityRef, voxelModels, refresh = [] }) {
  const drawn = useRef(false), models = voxelModels.filter((m) => m.readings3d && m.visible !== false && m.electrodes !== false), any = models.length > 0;
  useEffect(() => {
    if (!any && !drawn.current) return undefined;
    let alive = true;
    import("../../lib/viewer/electrodes3d.js").then((m) => {
      const root = groupRef.current?.parent;
      if (!alive || !root) return;
      drawn.current = any;
      if (m.drawElectrodes(root, originRef.current, models) && activityRef) activityRef.current = Date.now(); // #441 — the render loop draws them
    });
    return () => { alive = false; };
  }, [voxelModels, refresh[0], refresh[1]]);
}
