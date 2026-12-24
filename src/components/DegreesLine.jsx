// TASKS.csv #5593 — degree-like x / y: asked ("ask"), or said to be read as degrees ("set").
import React from "react";
import { crsName } from "../lib/reproject.js";
import { t as tr } from "../lib/i18n.js";

export const degreesAsked = () => tr("x / y look like degrees, not metres.");
export default function DegreesLine({ state, epsg, onDegrees, onMetres }) {
  if (!state) return null;
  return (
    <div role={state === "ask" ? "alert" : "note"} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", margin: "6px 0" }}>
      <span style={{ flex: 1 }}>{state === "ask" ? degreesAsked() : tr("Degrees, read as {crs}.", { crs: crsName(epsg) || `EPSG:${epsg}` })}</span>
      {state === "ask" && <>
        <button type="button" className="gs-btn gs-btn--sm" onClick={onDegrees}>WGS 84</button>
        <button type="button" className="gs-btn gs-btn--sm" onClick={onMetres}>{tr("Metres")}</button>
      </>}
    </div>
  );
}
