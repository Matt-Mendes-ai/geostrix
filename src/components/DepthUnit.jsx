// TASKS.csv #5747 — Metres / Feet for the depths of a file that has a dialog of its own (spectra, a mineral log, core photos)
import React from "react";
import { stepDialogStyles as S } from "./StepDialog.jsx";
import { unitChoices } from "../lib/headerUnits.js";
import { t as tr } from "../lib/i18n.js";

export default function DepthUnit({ feet, onChange, style }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", ...style }}>{tr("Depths")}
      <select data-depth-unit="" value={feet ? "ft" : "m"} onChange={(e) => onChange(e.target.value === "ft")} style={{ ...S.input, width: "auto", minWidth: 0, minHeight: 32 }}>{unitChoices(false).map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select></label>
  );
}
