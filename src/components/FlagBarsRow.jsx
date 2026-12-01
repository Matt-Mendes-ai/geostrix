// TASKS.csv #4196 (Kendal review, #4188) — a custom layer's 0 / 1 columns (SWIR white mica, chlorite, epidote present or not) as bar lanes side by side beside the
// trace, in 3D and in the section window: tick the columns in the layer's Style dialog. The choice is the layer's style `barFields`, saved with the project.
// Loaded with the Style dialog's Bars row (CustomBarRow), the column test (lib/customBars.js) with it.
import React, { useMemo } from "react";
import { flagFields } from "../lib/customBars.js";
import { MAX_BARS } from "../lib/traceBarsData.js";
import { t as tr } from "../lib/i18n.js";

export default function FlagBarsRow({ layer, style, onChange, row, lbl }) {
  const flags = useMemo(() => flagFields(layer), [layer]);
  if (!flags.length) return null;
  const on = (style?.barFields || []).filter((f) => flags.some((x) => x.field === f));
  const toggle = (f) => onChange({ barFields: on.includes(f) ? on.filter((x) => x !== f) : on.length >= MAX_BARS ? on : [...on, f] });
  return (
    <div style={{ ...row, alignItems: "flex-start" }}>
      <span style={{ ...lbl, paddingTop: 1 }}>{tr("Flag bars")}</span>
      <div style={{ flex: 1, display: "flex", flexWrap: "wrap", gap: "2px 12px" }}>
        {flags.map((c) => (
          <label key={c.field} style={{ display: "flex", gap: 5, alignItems: "center", cursor: "pointer", fontSize: "var(--font-size-sm)" }}>
            <input type="checkbox" checked={on.includes(c.field)} disabled={!on.includes(c.field) && on.length >= MAX_BARS} onChange={() => toggle(c.field)} />{c.label}
          </label>
        ))}
      </div>
    </div>
  );
}
