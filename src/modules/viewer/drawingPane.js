// TASKS.csv #5872 (Matt, 2026-12-26: "yes, fix the two buttons") — Unit polygons and Interpret cover the Geology map and Outcrop structures panes, which stay
// mounted under them so a pending import survives (#4070 part 5). The ribbon lit both, and a click on the covered one only switched its light. Now the
// covered pane's button is not lit, and a click on it closes the drawing pane and shows it: after one question when something in it would be lost.
import { useEffect } from "react";
import { keptFor } from "../../lib/leaveGuard.js";
import { t as tr } from "../../lib/i18n.js";

// kind: false | true (interpretation lines) | "polygon". drawing: the 3D view's { on, points, typed }
export const unfinished = (kind, drawing) => !!kind && ((!!drawing?.on && drawing.points?.length > 0) || !!drawing?.typed);

// the ribbon props of a pane the drawing pane covers. show(id): closes the drawing pane and opens id
export const coveredPaneProps = (paneProps, kind, drawing, show) => (id) => (kind
  ? { active: false, expanded: false, onClick: async () => { if (!unfinished(kind, drawing) || !(await keptFor([kind === "polygon" ? tr("Unit polygons") : tr("Interpretation lines")]))) show(id); } }
  : paneProps(id));

// a drawing pane tells the 3D view that it holds text no line or polygon has taken yet; closed, it holds none
export function useTypedDraft(typed, onTyped) {
  useEffect(() => { onTyped?.(!!typed); }, [!!typed]); // onTyped: a new function each render
  useEffect(() => () => onTyped?.(false), []);
}
