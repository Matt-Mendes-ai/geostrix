import React from "react";
import { t as tr } from "../lib/i18n.js";

// sample-type labels the QC rules don't know ("Split", "QC"): the user says what each is. Left as Sample, their rows count as samples.
export default function QcLabelAsk({ labels, value, onChange, sel }) {
  if (!labels.length) return null;
  const set = (label, cls) => { const next = { ...(value || {}) }; if (cls) next[label] = cls; else delete next[label]; onChange(next); };
  return (
    <div style={{ marginTop: 8, marginBottom: 8 }}>
      <div style={{ fontSize: "var(--font-size-base)", color: "var(--color-text)", marginBottom: 4 }} title={tr("Labels in the sample-type column that are not known. Left as Sample, their rows are counted as samples.")}>{tr("Unknown sample types")}</div>
      {labels.slice(0, 12).map(([label, n]) => (
        <div key={label} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
          <span style={{ width: 200, fontSize: "var(--font-size-sm)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label} ({n.toLocaleString()})</span>
          <select aria-label={label} value={value?.[label] || ""} onChange={(e) => set(label, e.target.value)} style={{ ...sel, flex: 1 }}>
            <option value="">{tr("Sample")}</option>
            <option value="duplicate">{tr("Duplicate")}</option>
            <option value="standard">{tr("Standard")}</option>
            <option value="blank">{tr("Blank")}</option>
          </select>
        </div>
      ))}
    </div>
  );
}
