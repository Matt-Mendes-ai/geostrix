// TASKS.csv #90 / #52 (d) — the topology check and the cross-cut (truncate against a dyke, split on a fault), moved out of ViewerModule.jsx
// verbatim to make room under its size cap (TASKS.csv #1084; side 1, 2026-11-15). No behaviour change: the same two buttons call them.
// TASKS.csv #4264 — the work itself is in surfaceChecksRun.js, loaded when a button is pressed (it was about 7 kB of the first screen's JavaScript); this hook keeps the busy flags.
import { useCallback, useState } from "react";
import { t as tr } from "../../lib/i18n.js";
import { errorNotice, notice, replaceNotices, asFailure } from "../../lib/notices.js";

export function useSurfaceChecks({ implicitSurfaces, surfaceLabels, implicitMeshesRef, implicitGroupRef, surfaceGeomCacheRef, setNotices, setImplicitSurfaces }) {
  // ---------- TASKS.csv #90 — topological relationship checking ----------
  // The consumer #83 was missing. Runs src/lib/topology.js over every surface currently in the scene,
  // using their #83 declared relationships, and reports the ones the GEOMETRY contradicts. Meshes are
  // handed over in SCENE space (up = +Y) — the check is scale/frame-agnostic, and this avoids
  // converting tens of thousands of vertices just to ask a yes/no question.
  const [topologyBusy, setTopologyBusy] = useState(false);
  const runTopologyCheck = useCallback(() => {
    if (!implicitSurfaces.length) { setNotices((p) => [...p, asFailure(notice("No generated surfaces to check yet."))]); return; }
    setTopologyBusy(true);
    // Deferred a tick so the "Checking..." state actually paints before a multi-second check on large
    // meshes blocks the main thread — same pattern the modelling tools use for their own busy state.
    setTimeout(async () => {
      try {
        const { topologyCheckRun } = await import("./surfaceChecksRun.js"); // #4264 — on use
        await topologyCheckRun({ implicitSurfaces, surfaceLabels, implicitMeshesRef, setNotices });
      } catch (err) {
        setNotices((p) => replaceNotices(p, "topologyCheck", errorNotice(tr("Topology check failed: {message}", { message: err.message }))));
      } finally {
        setTopologyBusy(false);
      }
    }, 40);
  }, [implicitSurfaces, surfaceLabels]);

  // ---------- TASKS.csv #52 (d) — CROSS-CUTTING: truncate a surface against a dyke, split it on a fault ----------
  // A stack (#61) leaves veins and dykes out by design, so cross-cutting is applied after the fact to the finished meshes (src/lib/crosscut.js,
  // checked against planted cases: TASKS.csv #52). The cutter's geometry decides: a closed body truncates the host, an open surface splits it
  // into two fault blocks. Meshes in SCENE space (up = +Y), as #90's checker.
  const [crossCutBusy, setCrossCutBusy] = useState(false);
  const runCrossCut = useCallback((hostId, cutterId) => {
    const host = implicitSurfaces.find((s) => s.id === hostId);
    const cutter = implicitSurfaces.find((s) => s.id === cutterId);
    if (!host || !cutter || hostId === cutterId) return;
    const hostMesh = implicitMeshesRef.current[hostId], cutMesh = implicitMeshesRef.current[cutterId];
    if (!hostMesh || !cutMesh) { setNotices((p) => [...p, notice("Cross-cut failed: one of the two surfaces has no mesh in the scene.")]); return; }
    setCrossCutBusy(true);
    setTimeout(async () => {
      try {
        const { crossCutRun } = await import("./surfaceChecksRun.js"); // #4264 — on use
        await crossCutRun({ hostId, cutterId, host, cutter, hostMesh, cutMesh, implicitGroupRef, implicitMeshesRef, surfaceGeomCacheRef, setNotices, setImplicitSurfaces });
      } catch (err) {
        setNotices((p) => [...p, errorNotice(tr("Cross-cut failed: {message}", { message: err.message }))]);
      } finally {
        setCrossCutBusy(false);
      }
    }, 40);
  }, [implicitSurfaces]);
  return { topologyBusy, runTopologyCheck, crossCutBusy, runCrossCut };
}
