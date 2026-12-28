// TASKS.csv #5937 — a hole's name in Best intercepts shows that hole alone in the 3D View; the holes the user had checked are kept, to be put back. Pure.
import { visibilityPatch, tickedHoles } from "../holeFilter.js";

const checked = (collars, visible) => [...new Set(tickedHoles(collars || [], visible).map((c) => c.hole_id))];
const alone = (ids, hole) => ids.length === 1 && ids[0] === hole;

// back: what the last link kept, { hole, visible } or null -> { visible, back }. A second link from the same table keeps the user's own holes, not the first link's
export function showHoleAlone(collars, visible, hole, back = null) {
  const now = checked(collars, visible);
  return { visible: visibilityPatch(visible, (collars || []).map((c) => c.hole_id), [hole], "only"), back: { hole, visible: back && alone(now, back.hole) ? back.visible : visible } };
}

// how many holes "Back to my holes" brings back: 0 (no button) once the user has checked others, or when every hole was shown (Show all does that)
export function holesToPutBack(collars, visible, back) {
  if (!back || !alone(checked(collars, visible), back.hole)) return 0;
  const mine = checked(collars, back.visible);
  return mine.length === new Set((collars || []).map((c) => c.hole_id)).size || alone(mine, back.hole) ? 0 : mine.length;
}
