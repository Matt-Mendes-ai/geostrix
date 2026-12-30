// TASKS.csv #5290 — the Grade shell pane's live preview of the cut-off: while the Cut-off step is open, a translucent "ghost" shell in the 3D view at
// the cut-off being typed (lib/viewer/shellCutPreview.js, in shellCut.worker.js). The composites are placed once per element and data settings (in
// slices, so the window paints), the coarse field is computed once per search in the worker, and each cut-off is a 20 ms cut there. Rules of every
// preview (lib/previewJob.js): 250 ms after the last change, the newest wins, a field no longer wanted is stopped (its worker terminated), the
// last ghost stays while a new one is on its way. It writes nothing: no surface is added, Run builds the real shell. The ghost is not a pick target.
import { createElement, useEffect, useRef, useSyncExternalStore } from "react";
import * as THREE from "three";
import { usePreviewJob, PREVIEW_SLICE } from "../../lib/usePreviewJob.js";
import { compositeDownholeSliced, samplePointsSliced } from "../../lib/compositeSliced.js";
import { rawSampleIntervals } from "../../lib/geochem.js";
import { desurveyHole } from "../../lib/desurvey.js";
import { packPointsSliced } from "../../lib/pointColumns.js";
import { excludeQAQC } from "../../lib/qaqc.js";
export { makeDraft } from "../../lib/viewer/shellCutPreview.js";
import { colors } from "../../lib/theme.js";
import { StepPreview } from "../../components/StepDialog.jsx";

const cancelled = () => Object.assign(new Error("Cancelled."), { cancelled: true });
// one worker for the pane's life; it keeps the last field. drop(wanted): terminate it if it is computing a field other than the one wanted.
function makeShellCutClient() {
  let worker = null, nextId = 0, fieldKey = null, fieldPromise = null, fieldBusy = false;
  const pending = new Map();
  const start = () => {
    if (worker) return worker;
    worker = new Worker(new URL("../../lib/viewer/shellCut.worker.js", import.meta.url), { type: "module" });
    worker.onmessage = (e) => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); if (e.data.ok) p.resolve(e.data); else p.reject(new Error(e.data.message)); };
    worker.onerror = (e) => { e.preventDefault?.(); stop(); };
    return worker;
  };
  const call = (msg, transfer = []) => new Promise((resolve, reject) => { const id = ++nextId; pending.set(id, { resolve, reject }); start().postMessage({ ...msg, id }, transfer); });
  const stop = () => { worker?.terminate(); worker = null; fieldKey = null; fieldPromise = null; fieldBusy = false; const all = [...pending.values()]; pending.clear(); all.forEach((p) => p.reject(cancelled())); };
  return {
    field(key, packed, settings) {
      if (fieldKey === key && fieldPromise) return fieldPromise;
      fieldKey = key; fieldBusy = true;
      const mine = (fieldPromise = call({ type: "field", key, packed, settings }).then((r) => { if (fieldPromise === mine) fieldBusy = false; return r; }, (err) => { if (fieldPromise === mine) { fieldKey = null; fieldPromise = null; fieldBusy = false; } throw err; }));
      return mine;
    },
    cut(key, iso, origin, limits, closed) { return call({ type: "cut", key, iso, origin, limits, closed }); }, // limits, closed: #5852
    drop(wanted) { if (fieldBusy && fieldKey !== wanted) stop(); },
    stop,
  };
}

export function useShellCutPreview({ enabled, symbol, unit, elementUnits, assays, includeQAQC = false, collars, survey, desurveyMethod, useComposites, compositeLength, minCoverage, capValue, searchRadius, cellSize, padding, method, minHoles, closeShell, planeSearch, shellMode = "tight", along = null /* #5990: { surface, record } */, cutoff, groupRef, originRef }) {
  const client = useRef(null);
  if (!client.current) client.current = makeShellCutClient();
  useEffect(() => () => client.current.stop(), []);
  const placed = useRef({ key: null, points: null });
  const data = useRef({ of: null, seq: 0 }); // the data arrays by identity
  if (data.current.of?.[0] !== assays || data.current.of?.[1] !== collars || data.current.of?.[2] !== survey) data.current = { of: [assays, collars, survey], seq: data.current.seq + 1 };
  const cap = Number.isFinite(capValue) && capValue > 0 ? capValue : null;
  const pointsKey = JSON.stringify([symbol, unit, !!includeQAQC, useComposites, compositeLength, minCoverage, cap, data.current.seq, desurveyMethod]);
  const fieldKey = JSON.stringify([pointsKey, searchRadius, cellSize, padding, method, minHoles, along && [along.record.id, along.record.print, along.record.acrossM]]);
  const wanted = useRef(null);
  wanted.current = enabled ? fieldKey : null;
  const key = enabled && symbol && Number.isFinite(cutoff) ? JSON.stringify([fieldKey, cutoff, !!planeSearch, shellMode, !!closeShell]) : null;
  const job = usePreviewJob(key, { pointsKey, fieldKey, cutoff }, async (a, signal) => {
    signal.addEventListener("abort", () => client.current.drop(wanted.current), { once: true });
    let pts = placed.current.key === a.pointsKey ? placed.current.points : null;
    if (!pts) {
      const rows = includeQAQC ? assays : excludeQAQC(assays); // QC inserts left out, as the run does (#266); its unsampled-metre fill is not applied
      const intervals = useComposites ? await compositeDownholeSliced(rows, symbol, unit, elementUnits, { length: compositeLength, minCoverage, capValue: cap }, { signal, rowsPerSlice: PREVIEW_SLICE })
        : rawSampleIntervals(rows, symbol, unit, elementUnits, { capValue: cap }).intervals;
      pts = (await samplePointsSliced(intervals, collars, survey, desurveyHole, desurveyMethod, { signal, rowsPerSlice: PREVIEW_SLICE })).points.map((p) => ({ x: p.x, y: p.y, z: p.z, value: p.value, length: p.length, hole_id: p.hole_id, from: p.from, to: p.to })); // from, to: the runs at the cut-off (#5852)
      placed.current = { key: a.pointsKey, points: pts };
    }
    if (!pts.length) return null;
    await client.current.field(a.fieldKey, await packPointsSliced(pts, { signal }), { cellSize, searchRadius, padding, method, minHoles, surface: along?.surface || null });
    if (signal.aborted) throw cancelled();
    const o = originRef?.current || { x: 0, y: 0, z: 0 };
    return client.current.cut(a.fieldKey, a.cutoff, { x: o.x, y: o.y, z: o.z }, { searchM: searchRadius, padM: padding, plane: !!planeSearch, mode: shellMode, surface: along?.surface || null }, !!closeShell); // #5852 — the run's own limits
  }, { enabled });
  // the ghost: the newest cut, while the step is open
  useEffect(() => {
    const g = groupRef?.current, r = job.result;
    if (!enabled || !g || !r?.positions?.length) return undefined;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(r.positions, 3));
    geo.setIndex(new THREE.BufferAttribute(r.index, 1));
    geo.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ color: colors.accent, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = "shell-cut-preview"; mesh.userData = { preview: true }; mesh.renderOrder = 2;
    mesh.raycast = () => {}; // not a hover / pick target
    g.add(mesh);
    return () => { g.remove(mesh); geo.dispose(); mat.dispose(); };
  }, [job.result, enabled]);
  if (!enabled || !(job.result || job.busy)) return null;
  return { node: createElement("span", { "data-preview": "shell", "data-preview-busy": job.busy ? "" : undefined }), stale: job.stale && job.running, onCancel: job.cancel };
}

// The Cut-off step's preview, drawn at the end of the step (StepPreview: tagged Approximate, Cancel while a stale one runs); props: useShellCutPreview's,
// with draft (makeDraft) for the value being typed.
export function ShellCutPreview({ draft, cutoff, ...rest }) {
  const typed = useSyncExternalStore(draft.subscribe, draft.get);
  const preview = useShellCutPreview({ ...rest, cutoff: typed ?? cutoff });
  return preview ? createElement(StepPreview, { preview, style: { marginTop: 6 } }) : null;
}
