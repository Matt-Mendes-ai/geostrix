// TASKS.csv #5956 (Matt's yes, 2026-12-28) — how many cells an imported block model keeps, and what they cost: a setting under Fine-tune in Block models (it had a panel and a ribbon button of its own, #5944).
import React from "react";
import { PanelFigures, StepBox } from "./tileParts.jsx";
import { useStore } from "../lib/store.jsx";
import { MAX_CELLS } from "../lib/voxel.js";
import { MAX_BLOCK_MODEL_BUDGET, MIN_CELL_BUDGET, clampCellBudget } from "../lib/estimationMeta.js";
import { openHelp } from "../lib/help.js";
import { t as tr } from "../lib/i18n.js";

// for the fold's count of changed settings: [its name, the cells now, the default]
export const budgetChange = (budget) => ["Cell budget", clampCellBudget(budget) || MAX_CELLS, MAX_CELLS];

export default function CellBudget() {
  const { voxelCellBudget, setVoxelCellBudget } = useStore(), cells = budgetChange(voxelCellBudget)[1], name = tr("Cell budget");
  return (
    <div className="cp-body" role="group" aria-label={name} data-cell-budget="" title={tr("Higher: more detail, slower (up to {max}). New imports only; kept on this computer.", { max: MAX_BLOCK_MODEL_BUDGET.toLocaleString() })}>
      <div className="bm-line"><b>{name}</b><button type="button" data-btn-own="" className="ge-pane-close ge-pane-help" onClick={() => openHelp("cell-budget")} aria-label={tr("Help: {name}", { name })} title={tr("Help for this tool (F1, works offline)")}>?</button></div>
      {/* #3926 — empty: the default; outside the limits: refused with a plain line (was clamped silently on leaving the box, #1074) */}
      <StepBox label={tr("Cells in one block model")} allowEmpty min={MIN_CELL_BUDGET} max={MAX_BLOCK_MODEL_BUDGET} value={voxelCellBudget ?? MAX_CELLS} onChange={(v) => setVoxelCellBudget(v)} />
      {/* TASKS.csv #2969 — what the number costs, where it is set */}
      <PanelFigures tiles={[[tr("Memory while open"), `${(cells * 0.4e-6).toFixed(2)} GB`], [tr("Default"), MAX_CELLS.toLocaleString()]]} />
      {voxelCellBudget != null && <button type="button" className="gs-btn gs-btn--block" onClick={() => setVoxelCellBudget(null)}>{tr("Reset to default")}</button>}
      <div className="tl-note">{tr("Larger models are merged into bigger blocks on import; the message says how much. Point surveys and rasters are not cut down.")}</div>{/* TASKS.csv #3442 (7) */}
    </div>
  );
}
