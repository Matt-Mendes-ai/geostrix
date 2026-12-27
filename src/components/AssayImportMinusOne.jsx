import React from "react";
import { t as tr } from "../lib/i18n.js";

// TASKS.csv #5851 — how many -1 cells each element has and how they are read (geochem.js minusOneIsCode), changeable per element: the assay and
// surface imports share it. list: minusOneList's
export default function AssayImportMinusOne({ list, onChange, style }) {
  if (!list.length) return null;
  const text = tr("-1 means below 1 (unticked: not assayed):");
  return (
    <div role="group" aria-label={text} data-minus-one="" style={{ display: "flex", flexWrap: "wrap", gap: "3px 14px", alignItems: "center", ...style }}>
      <span>{text}</span>
      {list.map((c) => (
        <label key={c.symbol} style={{ display: "inline-flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
          <input type="checkbox" checked={c.below} onChange={(e) => onChange(c.symbol, e.target.checked ? "bdl" : "missing")} />{c.symbol} <b>{c.n.toLocaleString()}</b></label>
      ))}
    </div>
  );
}
