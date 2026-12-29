// TASKS.csv #6014 — a vein's intercepts, moved out of the vein run (modules/viewer/modellingRuns.js) so that the Core codes card counts the readings at the
// same intercepts the build will take. c: the run's own context (modules/viewer/useModelling.js runContext).
import { effectiveCode } from "../modellingCodes.js";
import { interceptId, findOnTraceWorld } from "./modelHelpers.js";
import { mergeTouchingIntervals } from "./intervals.js";
import { pointInDomain } from "./faultSide.js";

// pick: a line of the vein tool's list: a Veins log code, 'litho:<code>' (#2226) or 'mcode:<name>' (#2533, its rows by their effective code)
export function veinPickOf(pick, { modellingCodes, lithoGroups }) {
  const isMcode = String(pick).startsWith("mcode:"), layer = String(pick).startsWith("litho:") || isMcode ? "litho" : "vein", value = layer === "litho" ? String(pick).slice(6) : pick;
  const groupOf = (v) => (lithoGroups || []).find((g) => (g.codes || []).includes(v))?.name || null;
  return { layer, value, ofVein: (r) => (isMcode ? effectiveCode(r, modellingCodes, groupOf) === value : r.value === value) };
}

export function veinIntercepts(pick, c) {
  const { layer, ofVein } = veinPickOf(pick, c), traceOf = new Map((c.tracesRef.current || []).map((t) => [t.hole_id, t])), o = c.originRef.current;
  const rows = (c.layers[layer] || []).filter((r) => ofVein(r) && r.hole_id != null
    && r.from != null && r.to != null && !isNaN(r.from) && !isNaN(r.to) && Number(r.to) > Number(r.from)
    && !c.excludedIntercepts.includes(interceptId(layer, r)) // #84 — reviewed-out intercepts never model
    && c.interceptInActiveSet(interceptId(layer, r))); // #52 (c) — restricted to the active intercept set, if any
  // TASKS.csv #354, #5649 — back-to-back or overlapping rows of this vein in one hole are one intercept (HW of the
  // first, FW at the deepest end), not several thin ones that the midplane/thickness fit would read as separate veins.
  const merged = mergeTouchingIntervals(rows);
  // Both contacts of every intercept, in world ENU (east, north, elevation) — the frame vein.js,
  // trueWidth.js and stereonet.js all speak, so no conversion happens inside the maths.
  const intercepts = [];
  let unplaceable = 0;
  for (const r of merged) {
    const t = traceOf.get(r.hole_id), a = t && findOnTraceWorld(t, Number(r.from)), b = t && findOnTraceWorld(t, Number(r.to));
    if (!a || !b) { unplaceable++; continue; }
    intercepts.push({ holeId: r.hole_id, from: Number(r.from), to: Number(r.to), hw: { x: a[0], y: a[1], z: a[2] }, fw: { x: b[0], y: b[1], z: b[2] } });
  }
  const domain = (c.domains || []).find((d) => d.id === c.modelDomainId) || null;
  const inDomain = (p) => pointInDomain({ x: p.x - o.x, y: p.z - o.z, z: -(p.y - o.y) }, domain, c.implicitMeshesRef.current); // the scene's axes
  return { rows, merged, intercepts, unplaceable, domain, used: domain ? intercepts.filter((i) => inDomain(i.hw) || inDomain(i.fw)) : intercepts };
}
