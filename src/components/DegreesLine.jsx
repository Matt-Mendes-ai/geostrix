// TASKS.csv #5593 — degree-like x / y: asked ("ask"), said to be read as degrees ("set"), or with no way to place them ("untied", a mine grid with no tie: #5994).
import React from "react";
import { crsName } from "../lib/reproject.js";
import { untiedPlace } from "../lib/gridImport.js";
import { t as tr } from "../lib/i18n.js";

export const degreesAsked = () => tr("x / y look like degrees, not metres.");
// what Import waits for; "" when nothing
export const degreesText = (state) => (state === "ask" ? degreesAsked() : state === "untied" ? `${degreesAsked()} ${untiedPlace()}` : "");
export default function DegreesLine({ state, epsg, onDegrees, onMetres }) {
  if (!state) return null;
  const asks = degreesText(state);
  return (
    <div role={asks ? "alert" : "note"} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", margin: "6px 0" }}>
      <span style={{ flex: 1 }}>{asks || tr("Degrees, read as {crs}.", { crs: crsName(epsg) || `EPSG:${epsg}` })}</span>
      {asks && <>
        {state === "ask" && <button type="button" className="gs-btn gs-btn--sm" onClick={onDegrees}>WGS 84</button>}
        <button type="button" className="gs-btn gs-btn--sm" onClick={onMetres}>{tr("Metres")}</button>
      </>}
    </div>
  );
}
