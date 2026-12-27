// TASKS.csv #5872 (Matt, 2026-12-26: "yes, fix the two buttons") — Unit polygons and Interpret cover the Geology map and Outcrop structures panes, which stay
// mounted under them so a pending import survives (#4070 part 5). The ribbon lit both, and a click on the covered one only switched its light. Now the
// covered pane's button is not lit, and a click on it closes the drawing pane and shows it: after one question when something in it would be lost.
import { useEffect } from "react";
import { keptFor } from "../../lib/leaveGuard.js";
import { t as tr } from "../../lib/i18n.js";

// kind: false | true (interpretation lines) | "polygon". drawing: the 3D view's { on, points, typed }
export const unfinished = (kind, drawing) => !!kind && ((!!drawing?.on && drawing.points?.length > 0) || !!drawing?.typed);

export const drawingName = (kind) => (kind === "polygon" ? tr("Unit polygons") : tr("Interpretation lines"));

// TASKS.csv #5875 (Matt, 2026-12-27) — a drawing belongs to the tab it was started on (drawing.tab) and rests while that tab is out of view: its corners took the
// clicks of every other tab. shown: the pane is on screen, on the tabs that have it; armed: clicks, the crosshair and Escape are the drawing's
export function drawingState(kind, drawing, { mode, visible, bare }) {
  const here = !drawing.on || drawing.tab === mode;
  return { shown: !!kind && here && (mode === "view" || mode === "surface"), armed: !!drawing.on && here && visible && !bare };
}

// TASKS.csv #5874 (Matt, 2026-12-26: "Fix both") — every way out of a drawing pane goes through here: its X, its own button, the other drawing pane, a covered
// pane's button. go() runs at once when nothing is drawn or typed, else after one question. One at a time: a second click while it is up is not asked again
let asking = false;
export async function leaveDrawing(kind, drawing, go) {
  if (asking) return;
  if (unfinished(kind, drawing)) {
    asking = true;
    try { if (await keptFor([drawingName(kind)])) return; } finally { asking = false; }
  }
  go();
}

// the ribbon props of a pane the drawing pane covers. show(id): closes the drawing pane and opens id
export const coveredPaneProps = (paneProps, kind, drawing, show) => (id) => (kind
  ? { active: false, expanded: false, onClick: () => leaveDrawing(kind, drawing, () => show(id)) }
  : paneProps(id));

// a drawing pane tells the 3D view that it holds text no line or polygon has taken yet; closed, it holds none
export function useTypedDraft(typed, onTyped) {
  useEffect(() => { onTyped?.(!!typed); }, [!!typed]); // onTyped: a new function each render
  useEffect(() => () => onTyped?.(false), []);
}
