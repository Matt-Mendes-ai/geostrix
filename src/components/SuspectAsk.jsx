import React from "react";
import { t as tr } from "../lib/i18n.js";

// TASKS.csv #5531 / #5568 — codes such as 9999 among the grades: asked before Import by the assay and surface imports
export const codesHint = () => tr("Answer about codes.");

export default function SuspectAsk({ suspects, value, onChange, style }) {
  if (!suspects.length) return null;
  return (
    <div role="group" style={style}>
      <div style={{ color: "var(--color-text)", marginBottom: 4 }}>{tr("Codes? {list}", { list: suspects.slice(0, 6).map((s) => `${s.name}: ${s.found.slice(0, 3).map(([v, n]) => `${v} ×${n}`).join(", ")}`).join("; ") })}</div>
      {[["missing", tr("Not assayed")], ["over", tr("Over range")], ["real", tr("Real values")]].map(([v, label]) => (
        <label key={v} style={{ display: "inline-flex", gap: 6, alignItems: "center", cursor: "pointer", marginRight: 14 }}>
          <input type="radio" name="suspectmode" checked={value === v} onChange={() => onChange(v)} />{label}</label>
      ))}
    </div>
  );
}
