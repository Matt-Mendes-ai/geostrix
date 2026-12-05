// TASKS.csv #3197 / #4309 — the per-cent columns that hold ppm (lib/percentAsPpm.js), said where the unit menus are, with one button to read them as ppm.
// Shared by the assay import and the surface-sample import; nothing converts until the user chooses.
import React from "react";
import { t as tr } from "../lib/i18n.js";

export default function AssayImportPercentNote({ list, onUse }) { // list: percentColumnsReadingPpm's; onUse(symbols)
  if (!list.length) return null;
  return (
    <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", margin: "4px 0", lineHeight: 1.45 }}>
      {tr("Pick ppm below if right: these columns read in per cent run far past 100 % ({list}). Or:", { list: list.map((o) => tr("{header} (median {median} %, up to {max} %)", { header: o.header, median: Math.round(o.median).toLocaleString(), max: Math.round(o.max).toLocaleString() })).join(", ") })}{" "}
      <button type="button" onClick={() => onUse(list.map((o) => o.symbol))} className="gs-btn gs-btn--sm" style={{ cursor: "pointer", padding: "1px 8px" }}>{list.length > 1 ? tr("Read these {n} as ppm", { n: list.length }) : tr("Read {header} as ppm", { header: list[0].header })}</button>
    </div>
  );
}
