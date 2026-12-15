// TASKS.csv #4964 — the drift choice for kriging, shared by the Estimation dialog and the Variogram tool (one set of words): none (ordinary
// kriging), elevation, or x, y and elevation. The Variogram tool's choice removes that drift before pairing, and goes with the variogram it sends.
import React from "react";
import { t as tr } from "../lib/i18n.js";

export const DRIFTS = ["none", "z", "xyz"];
export const driftLabel = (d) => (d === "z" ? tr("Elevation") : d === "xyz" ? tr("x, y, elevation") : tr("None"));

export function DriftSelect({ value, onChange, labelStyle, inputStyle }) {
  return (
    <label style={labelStyle}>{tr("Drift")}
      <select value={value} onChange={(e) => onChange(e.target.value)} style={inputStyle}>
        {DRIFTS.map((d) => <option key={d} value={d}>{driftLabel(d)}</option>)}
      </select>
    </label>
  );
}
