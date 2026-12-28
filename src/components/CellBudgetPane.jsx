// TASKS.csv #5944 — the 3D view cell budget panel of 3D Modelling, which Geophysics opens too: how many cells an imported block model keeps, and what they cost.
import React from "react";
import { Settings2 } from "./icons.js";
import { PanelFigures, StepBox } from "./tileParts.jsx";
import { Head } from "./paneParts.jsx";
import { useStore } from "../lib/store.jsx";
import { MAX_CELLS } from "../lib/voxel.js";
import { MAX_BLOCK_MODEL_BUDGET, MIN_CELL_BUDGET, clampCellBudget } from "../lib/estimationMeta.js";
import { t as tr } from "../lib/i18n.js";

export default function CellBudgetPane({ header, onClose }) {
  const { voxelCellBudget, setVoxelCellBudget } = useStore(), cells = clampCellBudget(voxelCellBudget ?? MAX_CELLS);
  return (
    <>
      <Head header={header} title="3D view cell budget" icon={Settings2} tone="view" onClose={onClose} />
      <div className="gs-steps cp" data-tiles="" data-step-pane="budget">
        <div className="tl-card" title={tr("Higher: more detail, slower (up to {max}). New imports only; kept on this computer.", { max: MAX_BLOCK_MODEL_BUDGET.toLocaleString() })}>
          {/* #3926 — empty: the default; outside the limits: refused with a plain line (was clamped silently on leaving the box, #1074) */}
          <StepBox label={tr("Cells in one block model")} allowEmpty min={MIN_CELL_BUDGET} max={MAX_BLOCK_MODEL_BUDGET} value={voxelCellBudget ?? MAX_CELLS} onChange={(v) => setVoxelCellBudget(v)} />
          {/* TASKS.csv #2969 — what the number costs, where it is set */}
          <PanelFigures tiles={[[tr("Memory while open"), `${(cells * 0.4e-6).toFixed(2)} GB`], [tr("Default"), MAX_CELLS.toLocaleString()]]} />
          {voxelCellBudget != null && <button type="button" className="gs-btn gs-btn--block" onClick={() => setVoxelCellBudget(null)}>{tr("Reset to default")}</button>}
          <small>{tr("Larger models are merged into bigger blocks on import; the message says how much. Point surveys and rasters are not cut down.")}</small>{/* TASKS.csv #3442 (7) */}
        </div>
      </div>
    </>
  );
}
