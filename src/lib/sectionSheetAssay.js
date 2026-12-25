// TASKS.csv #5705 — what a Cross-section sheet colours its holes by when the section itself shows no assays (none switched on in the 3D view):
// the chosen element, else the first, in the classes the 3D view would give it, cut to the buffer as the section's own assays are.
import { assayLegendGroups, assayColorFor, assayHueIndex, ASSAY_ELEMENT_COLORS } from "./legendGroups.js";
import { seedBreaks } from "./colorRamp.js";
import { sectionAssayPoints } from "./sectionAssayPoints.js";
import { clipAssayToRuns } from "./sectionCorridor.js";

// -> { points, assayWhole, assayLegend } as the section payload's own, or null (no results of an element on these holes)
export function sheetAssayFor({ assays = [], assayElements = [], chosen = null, assayStyle = {}, rangeFor = null, holes = [] }) {
  const e = [chosen, ...assayElements.map((x) => x.symbol)].map((sym) => assayElements.find((x) => x.symbol === sym)).find((x) => x && assays.some((r) => r.values?.[x.symbol] != null));
  if (!e) return null;
  const sym = e.symbol, rows = assays.filter((r) => r.values?.[sym] != null);
  const style = assayStyle[sym]?.breaks?.length ? assayStyle[sym]
    : { ...assayStyle[sym], breaks: seedBreaks(rangeFor?.(sym) || { min: 0, max: 0 }, assayStyle[sym]?.color || ASSAY_ELEMENT_COLORS[assayHueIndex(sym, assayElements) % ASSAY_ELEMENT_COLORS.length]) };
  const made = sectionAssayPoints(rows, { sym, idx: 0, u: e.unit || "", style, color: (v) => assayColorFor(v, assayHueIndex(sym, assayElements), style), label: () => sym });
  const runs = new Map(holes.map((h) => [h.hole_id, h.runs]));
  const all = [...made.points, ...made.below];
  const inRuns = (p) => (runs.get(p.hole_id) || [[-Infinity, Infinity]]).some(([a, b]) => p.assay.from >= a - 1e-6 && p.assay.to <= b + 1e-6);
  const cut = new Set(all.filter((p) => !inRuns(p)).map((p) => p.hole_id));
  return {
    points: made.points.flatMap((p) => (runs.get(p.hole_id) ? clipAssayToRuns(p, runs.get(p.hole_id)) : [p])),
    assayWhole: all.filter((p) => cut.has(p.hole_id)),
    assayLegend: assayLegendGroups({ assays, assayElements, assayVisible: true, assayDisplayElements: [sym], assayStyle: { ...assayStyle, [sym]: style }, asStored: true }),
  };
}
