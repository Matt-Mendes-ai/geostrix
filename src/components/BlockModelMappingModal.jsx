// TASKS.csv #410 — confirm a block-model CSV's columns before import: centroid X/Y/Z, block sizes (or
// infer them from the centroid spacing) and which attributes to bring in (one block model each). The
// guesses come from lib/blockModelCsv.js (Micromine / Datamine / Vulcan / generic names).
import React, { useMemo, useState } from "react";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell (Escape and the focus trap)
import { backdropProps, sel } from "../lib/modalStyles.js";
import { partialColumns } from "../lib/blockModelCsv.js"; // TASKS.csv #5643
import { mergedMessage } from "../lib/rockUnits.js"; // TASKS.csv #5516
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786

// TASKS.csv #5779 — the labels are translated where they are shown (tr)
const ROLES = [
  ["x", "Centroid X (east)", true], ["y", "Centroid Y (north)", true], ["z", "Centroid Z (elevation)", true],
  ["dx", "Block size X", false], ["dy", "Block size Y", false], ["dz", "Block size Z", false],
];

export default function BlockModelMappingModal({ fileName, headers, rows, numeric, rowCount, guess, maxCells, onImport, onClose }) {
  const [picked, setMapping] = useState(guess.mapping);
  const [attrs, setAttrs] = useState(new Set(guess.defaultAttributes));
  // TASKS.csv #5643 — a column that says how much of each block is filled: taken from our own file, offered for another program's
  const { dx, dy, dz, own } = picked, parts = useMemo(() => partialColumns(headers, rows, { dx, dy, dz, own }), [headers, rows, dx, dy, dz, own]);
  const mapping = parts.some((p) => p.name === picked.volume) ? picked : { ...picked, volume: "" };
  const offered = !mapping.volume && parts.find((p) => p.smaller > 0);
  const options = numeric.length ? numeric : headers;
  const attrChoices = (mapping.units ? guess.attributes : options).filter( /* units: #5516, a file with no grade */ (h) => ![mapping.x, mapping.y, mapping.z, mapping.dx, mapping.dy, mapping.dz].includes(h));
  const placed = !!(mapping.x && mapping.y && mapping.z);
  const ready = placed && attrs.size > 0;
  const small = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 };
  // TASKS.csv #4073 (Matt: "too wordy … cut, don't just cap"), #5779 — one screen: which columns place the blocks at the left, the file's first rows with the part each
  // column plays and the attributes to bring in at the right. The row count stays seen; how the guesses are made and
  // what "infer" does are in the Help card. Two protective lines stay seen: a rotated model would be drawn in the wrong place, and over the cell budget the
  // blocks are merged. The backdrop still does not close it (work in it).
  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: 4 }}>{tr("Block model columns")}</summary>
      <div style={small}>{tr("Check the columns GeoStrix guessed; sizes left on \"infer\" are taken from the spacing between centroids.")}</div>
      <div style={{ ...small, marginTop: 6 }}>{tr("Rotated models: their centroids are in a local frame.")}</div>
      {rowCount > maxCells && !mapping.units && <div style={{ ...small, marginTop: 6 }}>{tr("Merging is fine for grades and densities, meaningless for coded attributes such as a numeric rock type.")}</div>}
    </details>
  );
  const roleOf = (h) => { const r = ROLES.find(([k]) => mapping[k] === h); return r ? tr(r[1]) : mapping.volume && mapping.volume === h ? tr("Filled volume") : ""; };
  const pick = { ...sel, padding: "5px 8px", minHeight: 32, boxSizing: "border-box", width: "100%" }, head = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 2 };
  const line = { display: "grid", gridTemplateColumns: "minmax(0, 1fr) 176px", gap: 10, alignItems: "center", color: "var(--color-text)", fontSize: "var(--font-size-base)" };
  const cell = { padding: "4px 8px", whiteSpace: "nowrap", textAlign: "start", borderTop: "1px solid var(--color-border)" };
  const render = () => (
    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 10, fontSize: "var(--font-size-base)" }}>
      <div><span className="ge-stat" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("Rows")} <b>{rowCount.toLocaleString()}</b></span></div>
      <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={{ flex: "0 1 336px", minWidth: 260, display: "flex", flexDirection: "column", gap: 7 }}>
          <div style={head}>{tr("Column mapping")}</div>
          {ROLES.map(([k, label, required]) => (
            <label key={k} style={line}>
              <span>{tr(label)}{required ? " *" : ""}</span>
              <select value={mapping[k] || ""} onChange={(e) => setMapping((m) => ({ ...m, [k]: e.target.value }))} style={required && !mapping[k] ? { ...pick, borderColor: "var(--color-warn-border)" } : pick} aria-label={tr(label)}>
                <option value="">{required ? tr("— pick a column —") : tr("infer from spacing")}</option>
                {options.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
            </label>
          ))}
          {parts.length > 0 && (
            <label style={line}>
              <span>{tr("Filled volume")}</span>
              <select value={mapping.volume} onChange={(e) => setMapping((m) => ({ ...m, volume: e.target.value }))} style={pick}>
                <option value="">{tr("full")}</option>
                {parts.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
              </select>
            </label>
          )}
          {offered && <div role="note" style={warn}>{tr("{name}: {n} partial blocks?", { name: offered.name, n: offered.smaller.toLocaleString() })}</div>}
        </div>
        <div style={{ flex: "1 1 420px", minWidth: 0, display: "flex", flexDirection: "column", gap: 12 }}>
          <div>
            <div id="bm-preview" style={head}>{tr("Preview")}</div>
            <div data-bm-preview="" tabIndex={0} role="region" aria-labelledby="bm-preview" style={{ overflowX: "auto", border: "1px solid var(--color-border)", borderRadius: 6 }}>
              <table dir="ltr" style={{ borderCollapse: "collapse", width: "100%", fontSize: "var(--font-size-sm)" }}>
                <thead><tr>{headers.map((h) => { const role = roleOf(h), attr = !role && attrs.has(h); return <th key={h} style={{ ...cell, borderTop: "none", verticalAlign: "top", fontWeight: 600, background: role || attr ? "var(--color-warn-bg)" : "var(--color-bg-subtle)", color: role || attr ? "var(--color-text)" : "var(--color-text-muted)" }}>{h}<div dir="auto" style={{ fontWeight: 400, fontSize: "var(--font-size-xs)", whiteSpace: "normal", maxWidth: 78, lineHeight: 1.25, color: attr ? "var(--color-success-fg)" : "var(--color-accent-dark)" }}>{role || (attr ? tr("Attribute") : "")}</div></th>; })}</tr></thead>
                <tbody>{rows.slice(0, 5).map((r, i) => <tr key={i}>{headers.map((h) => <td key={h} style={roleOf(h) || attrs.has(h) ? { ...cell, background: "var(--color-warn-bg)" } : cell}>{r[h] == null ? "" : String(r[h])}</td>)}</tr>)}</tbody>
              </table>
            </div>
          </div>
          <div>
            <div style={{ ...head, marginBottom: 5 }}>{tr("Attributes (one block model each)")}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, maxHeight: 150, overflow: "auto" }}>
              {attrChoices.length === 0 && <span style={{ color: "var(--color-text-muted)" }}>{tr("No numeric attribute columns found.")}</span>}
              {attrChoices.map((h) => (
                <label key={h} style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 10px", border: `1px solid var(--color-${attrs.has(h) ? "selected-border" : "border"})`, borderRadius: 999, cursor: "pointer", background: attrs.has(h) ? "var(--color-selected-bg)" : "transparent" }}>
                  <input type="checkbox" checked={attrs.has(h)} onChange={() => setAttrs((s) => { const n = new Set(s); n.has(h) ? n.delete(h) : n.add(h); return n; })} /> {h}
                </label>
              ))}
            </div>
          </div>
          <div style={small}>{tr("Rotated block models are not supported: they would be drawn in the wrong place.")}</div>
        </div>
      </div>
      {rowCount > maxCells && (
        <div role="note" style={warn}>{mapping.units ? mergedMessage(maxCells) : tr("Over the {maxCells}-cell budget: blocks will be merged (volume-weighted mean), meaningless for coded attributes.", { maxCells: maxCells.toLocaleString() })}</div>
      )}
    </div>
  );
  const steps = [{ key: "columns", label: tr("Columns"), render, hint: !placed ? tr("Pick the centroid X, Y and Z columns.") : attrs.size > 0 ? "" : tr("Tick at least one attribute."),
    primary: { label: tr("Import {size} {v}", { size: attrs.size, v: tr(attrs.size === 1 ? "block model" : "block models") }), onClick: () => onImport(mapping, [...attrs]), disabled: !ready } }];
  const heading = tr("Block model columns: {fileName}", { fileName }); // the dialog's name, seen (a JSX title= would count it as a tooltip)
  return <StepDialog asks title={heading} onClose={onClose} steps={steps} at={0} onAt={() => {}} help={help} inlineHint width="min(1080px, 96vw)" overlayProps={backdropProps(null)} />;
}

const warn = { fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 6, padding: "7px 9px", lineHeight: 1.45 };
