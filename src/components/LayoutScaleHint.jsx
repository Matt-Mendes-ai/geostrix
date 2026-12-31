// TASKS.csv #2716, #6092 — a view and a drill plan can each print their own scale in the frame: the note on a page whose maps are at different scales
import React from "react";
import { Note } from "./layoutPanelParts.jsx";
import { frameScaleText, pageScaleTexts } from "../lib/layoutGeometry.js";
import { t as tr } from "../lib/i18n.js";

// TASKS.csv #2760 — the page's maps are at several scales and this one does not print its own
export function ScaleHint({ sel, elements, updateSelected }) {
  const s = frameScaleText(sel), all = s && !sel.scaleCaption ? pageScaleTexts([sel, ...elements.filter((o) => o.id !== sel.id)]) : [];
  return all.length > 1 ? (
    <Note warn>{tr("This page's maps are at different scales ({list}).", { list: all.join(", ") })}{" "}
      <button type="button" onClick={() => updateSelected({ scaleCaption: true })} className="gs-btn gs-btn--sm">{tr("Print it")}</button></Note>
  ) : null;
}
