// TASKS.csv #2650 — Stope outlines' answer to its own flat-body warning (#2438): the body judged by grade-thickness in square panels
// (lib/flatPanels.js). The model (weighed by the one density rule, #5762), grade cut-off and density are the pane's; the panel side and the GT cut-off are typed here, with no default.
import React, { useMemo, useState } from "react";
import { blockModelGrid, gridPanels } from "../lib/flatPanels.js";
import { rowsDiffer } from "../lib/rowsDiffer.js"; // TASKS.csv #5766
import { gradeUnitText } from "../lib/pitShell.js";
import { t as tr } from "../lib/i18n.js";
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926

const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4, marginTop: 4 };
const row = { display: "flex", alignItems: "center", gap: 6, justifyContent: "space-between", marginTop: 4, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" };
const big = (v) => new Intl.NumberFormat(undefined, { notation: "compact", maximumSignificantDigits: 3 }).format(v);
const sig = (v) => String(Number(Number(v).toPrecision(3)));

export default function FlatPanels({ model, cutoff, density, unit, element, inputStyle }) {
  const [panelText, setPanelText] = useState(""), [gtText, setGtText] = useState("");
  const panelM = Number(panelText), gtCut = Number(gtText);
  const twice = useMemo(() => rowsDiffer(model), [model]);
  const grid = useMemo(() => (model && !twice ? blockModelGrid(model.cells, cutoff, { density }) : null), [model, cutoff, twice, density]);
  const res = useMemo(() => (grid && panelM > 0 && gtText !== "" && gtCut >= 0 ? gridPanels(grid, { panelM, gtCut, density }) : null), [grid, panelM, gtText, gtCut, density]);
  const u = `${gradeUnitText(unit, element)}${element ? ` ${element}` : ""}`.trim();
  if (!model) return <div style={note}>{tr("Block model removed: run the outlines again.")}</div>; // TASKS.csv #5035 — never another model in its place
  return (
    <div style={{ marginTop: 6, paddingTop: 6, borderTop: "1px solid var(--color-border)" }}>
      <div style={{ ...note, marginTop: 0 }}>{tr("Flat-body panels: thickness and grade × thickness per column above the cut-off; a panel counts when its mean reaches the cut-off below.")}</div>
      <label style={row}>{tr("Panel side (m)")}<NumberInput allowEmpty min={0} value={panelText} onChange={(v) => setPanelText(v == null ? "" : String(v))} style={inputStyle} aria-label={tr("Panel side (m)")} /></label>
      <label style={row}>{tr("Grade × thickness cut-off ({u}·m)", { u })}<NumberInput allowEmpty min={0} value={gtText} onChange={(v) => setGtText(v == null ? "" : String(v))} style={inputStyle} aria-label={tr("Grade × thickness cut-off")} /></label>
      {twice && <div role="note" style={{ ...note, color: "var(--color-warn-text)" }}>{twice}</div>}
      {res && <div style={{ ...note, color: "var(--color-text-secondary)" }}>{res.totals.orePanels
        ? tr("{n} of {m} panels reach it: {a} ha, {t} t at {g} {u} over a mean {h} m.", { n: res.totals.orePanels, m: res.totals.panels, a: sig(res.totals.area / 10000), t: big(res.totals.tonnes), g: sig(res.totals.grade), u, h: sig(res.totals.thick) })
        : tr("None of the {m} panels reaches it.", { m: res.totals.panels })}</div>}
      {res && <div style={note}>{tr("Squares on the block model's plan, not a mine design. From drillholes instead: 3D Modelling › Grade estimation › Grade × thickness in plan, its Panel side.")}</div>}
    </div>
  );
}
