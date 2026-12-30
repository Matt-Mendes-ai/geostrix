// What "Shell at this range" does (lib/voxelShell.js): moved out of ViewerModule.jsx for TASKS.csv #5725, loaded on use. c: { setNotices, addUndrilledSolid }.
import { fig } from "../../lib/metreUnits.js";
import { t as tr } from "../../lib/i18n.js";
import { groundCounted } from "../../lib/unmeasuredText.js"; // TASKS.csv #5863
import { asFailure, errorNotice, notice } from "../../lib/notices.js";
import { unitSupport } from "../../lib/unitSupport.js"; // #2096
import { blocksOnce } from "../../lib/repeatedBlocks.js"; // TASKS.csv #5761
import { blocksRefused } from "../../lib/turnedBlocks.js"; // TASKS.csv #5766
import { blocksCounted, countedTag, measuredModel } from "../../lib/viewer/geomath.js"; // TASKS.csv #5863

export async function makeVoxelShellWith({ setNotices, addUndrilledSolid }, whole, { largestOnly = false } = {}) { // largestOnly: #1840
  const model = measuredModel(whole), counts = blocksCounted(whole); // #5863
  const lo = Number.isFinite(model.threshold) ? model.threshold : -Infinity, hi = Number.isFinite(model.rangeMax) ? model.rangeMax : Infinity;
  const { voxelShell, shellRecord } = await import("../../lib/voxelShell.js");
  const twice = blocksOnce(model.cells), no = blocksRefused(model); // #5761 — as Grade-tonnage: once when the rows agree, nothing when they do not
  if (no) { setNotices((p) => [...p, errorNotice(no)]); return; }
  const r = voxelShell(model, { lo, hi, largestOnly });
  const fmtB = (v, open) => (Number.isFinite(v) ? String(+v.toPrecision(3)) : open);
  if (!r) { setNotices((p) => [...p, asFailure(notice("No shell for \"{name}\" at {lo} to {hi}: no cell in that range, or the model is not on a rectilinear grid (sub-blocked or rotated).", { name: model.name, lo: fmtB(lo, "−∞"), hi: fmtB(hi, "∞") }))]); return; }
  // TASKS.csv #4287 (7) — a Max at or above the model's highest block does not bound the shell: named '500–1140' for a model whose highest block is 1,136.3 (the box says Max 1136), it is '≥ 500'
  const hiBinds = Number.isFinite(hi) && !(Number.isFinite(model.max) && hi >= model.max);
  const rangeText = Number.isFinite(lo) && hiBinds ? `${fmtB(lo)}–${fmtB(hi)}` : Number.isFinite(lo) ? `≥ ${fmtB(lo)}` : `≤ ${fmtB(hi)}`;
  const kept = largestOnly && r.bodies > 1;
  const name = `${model.name} ${rangeText}${model.property ? ` ${model.property}` : ""} shell${kept ? " (largest body)" : ""}${countedTag(whole)}`;
  const closure = r.closingVertices > 0 ? "artificial" : "natural";
  const { volumeM3, params } = shellRecord(model, { lo, hi }, r, kept), included = model.cells.filter((c) => c.unmeasured && c.value >= lo && c.value <= hi).length;
  if (whole.params?.searchAlong) params.searchAlong = whole.params.searchAlong; // TASKS.csv #5990: as thick as the model it is cut from
  if (counts) Object.assign(params, { blocksCounted: counts, ...(whole.seenBody ? { seenBody: whole.seenBody } : {}) /* #5877 */, ...(included ? { extrapolatedCellsInRange: included } : {}) });
  const cells = (kept ? r.keptCells : r.cellsInside).toLocaleString(), vol = fig(Math.round(volumeM3).toLocaleString()); // TASKS.csv #5725 — its blocks' volume
  addUndrilledSolid({ name, positions: r.positions, indices: r.indices, volumeM3, type: "geophysical_shell", closure, color: "#7b3fa0", tag: "voxelshell", params, tip: `${name}\n${cells} cells in the range\n${vol} m³` });
  setNotices((p) => [...p, notice("Added \"{name}\": {cells} cell(s) in the range, {vol} m³ → a lattice of {nx}×{ny}×{nz} nodes at {dx} m{v} → {faces} faces{v2}. A property's shell is a target outline, not a geological contact.", { name, cells, vol, nx: r.nodes[0], ny: r.nodes[1], nz: r.nodes[2], dx: +r.spacing[0].toFixed(1), v: r.coarsened ? tr(" (coarser than the blocks: approximate shape)") : "", faces: (r.indices.length / 3).toLocaleString(), v2: r.closingVertices ? tr("; closed at the model's edge on {n} vertex(es), so part of its boundary is the model box, not the anomaly", { n: r.closingVertices.toLocaleString() }) : "" })]);
  if (counts) setNotices((p) => [...p, groundCounted(whole)]); // #5863
  if (twice.same) setNotices((p) => [...p, notice("{n} repeated block(s) counted once.", { n: twice.same.toLocaleString() })]);
  // #2096 (review #2013, Woodjam) — a shell cut from a one-hole / extrapolated estimate says so here too, not only in Undrilled zones
  const sup = unitSupport(r.support);
  if (sup?.weak) setNotices((p) => [...p, notice("\"{name}\" is cut from an estimate that rests on thin data: {v} of the {cells} cells in the range are informed by only ONE hole{v2}. Its shape away from the drilling is the interpolator's, not the rock's.", { name, v: sup.oneHoleShare != null ? `${Math.round(100 * sup.oneHoleShare)} %` : "—", cells: r.cellsInside.toLocaleString(), v2: sup.extrapolatedShare != null ? tr(" and {q} % are extrapolated", { q: Math.round(100 * sup.extrapolatedShare) }) : "" })]);
  // #1840 — how many bodies the range holds, and what keeping one left out
  if (r.bodies > 1) setNotices((p) => [...p, notice(kept ? "The range holds {n} separate bodies; only the largest ({pct} % of the volume) was kept." : "The range holds {n} separate bodies, all in this shell: tick Largest body only for the main one.", { n: r.bodies.toLocaleString(), pct: Math.round((100 * r.keptVolumeM3) / r.cellVolumeM3) })]);
}
