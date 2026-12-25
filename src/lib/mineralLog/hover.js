// TASKS.csv #5775 — a mineral log is not drawn where it names no mineral, so the rock is seen there. Pointing at the rock, or Identify, says which it is: read with no
// mineral, or not read. Loaded the first time a shown log is pointed at.
import { depthOnTrace } from "../viewer/traceDepth.js";
import { logGapAt, fieldFor, NO_MINERAL } from "./names.js";
import { t as tr } from "../i18n.js";

// the shown mineral logs of the view (drillholeScene marks their groups), but the one that was hit
export const logsShown = (groups, hit = null) => Object.values(groups || {}).filter((g) => g?.visible && g.userData?.mineralLog && g !== hit?.object?.parent).map((g) => g.userData.mineralLog);

// -> [[layer name, "No mineral" | "no reading", the length's row or null]] for a hole at a point of the scene
export function logGaps(logs, holeId, point, traces) {
  const md = depthOnTrace((traces || []).find((t) => t.hole_id === holeId)?.pts, point);
  return md == null ? [] : logs.map((l) => [l, logGapAt(l, holeId, md)]).filter(([, g]) => g).map(([l, g]) => [l.name, g.kind === "none" ? tr(NO_MINERAL) : tr("no reading"), g.row || null]);
}
export function tipWithLogs(text, hit, groups, traces) {
  const u = hit.object.userData, hole = u?.row?.hole_id || u?.holeId;
  if (!hole) return text;
  return [text, ...logGaps(logsShown(groups, hit), hole, hit.point, traces).map(([n, w]) => `${n}: ${w}`)].join("\n");
}
// Identify: a line in the card of whatever was hit on the hole, with the share of the readings that name nothing
export const gapFields = (logs, hole, point, traces) => logGaps(logs, hole, point, traces).map(([n, w, row]) => [n, row ? `${w} (${row[fieldFor(NO_MINERAL)]} %)` : w]);
