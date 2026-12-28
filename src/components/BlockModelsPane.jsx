// TASKS.csv #5944 (Matt's yes, 2026-12-27) — the Block models panel of 3D Modelling, which Geophysics opens too: the models first, a card each, then the import and what the exports write.
import React, { useEffect, useRef, useState } from "react";
import { Box, FileSpreadsheet, Grid3x3, Loader2 } from "./icons.js";
import { FoldCard } from "./CardPane.jsx";
import { RowPick, Squares } from "./tileParts.jsx";
import { Head, ImportNote } from "./paneParts.jsx";
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx";
import BlockModelMappingModal from "./BlockModelMappingModal.jsx";
import BlockModelOne from "./BlockModelOne.jsx";
import CellBudget, { budgetChange } from "./CellBudget.jsx";
import { useBlockModelActions } from "./blockModelActions.js";
import { useStore } from "../lib/store.jsx";
import { onAsked, takeAsked } from "../lib/blockModelLinks.js";
import { scopeOf, useKeptPane } from "../lib/keptState.js";
import { t as tr } from "../lib/i18n.js";

export default function BlockModelsPane({ header, onClose, onZoom = null }) {
  const { voxelModels, voxelCellBudget, getProjectToken } = useStore();
  const a = useBlockModelActions(), n = voxelModels.length;
  const ubcInput = useRef(null), csvInput = useRef(null), sgridInput = useRef(null); // sgrid: TASKS.csv #2726 — a GOCAD SGrid with its side files
  const scope = scopeOf(getProjectToken()), [openId, setOpenId] = useKeptPane(scope, "blocks.open", undefined); // undefined: the newest model; { closedAt }: none, closed when there were that many (#5971; null reads as undefined)
  const [importing, setImporting] = useState(false);
  const open = openId === undefined || n > openId.closedAt ? voxelModels[n - 1]?.id : openId;
  // TASKS.csv #3756 (2) — a UBC mesh and its model dropped on the 3D View, or handed over by the DC / IP panel: read together
  useEffect(() => onAsked(() => { const files = takeAsked("files"); if (files?.length) a.importUBC(files); }), []);
  // a model that was just added opens; one that was removed does not hold the place
  const count = useRef({ scope, n });
  useEffect(() => {
    const was = count.current; count.current = { scope, n };
    if (was.scope !== scope) return; // another project tab
    if (n > was.n) { setOpenId(undefined); setImporting(false); } else if (n < openId?.closedAt) setOpenId({ closedAt: n });
  }, [scope, n]);
  const hasSet = voxelModels.some((m) => m.params?.set);
  const file = (ref, props, take) => <input ref={ref} type="file" style={{ display: "none" }} {...props} onChange={(e) => { take(e.target.files); e.target.value = ""; }} />;
  return (
    <>
      <Head header={header} title="Block models" icon={Box} tone="data" onClose={onClose} sub={n ? <small>{n === 1 ? tr("1 model") : tr("{n} models", { n })}</small> : null} />
      <div className="gs-steps cp" data-tiles="" data-step-pane="blocks">
        {a.voxelBusy && <div className="tl-card" role="status"><span className="cp-tick"><Loader2 size={14} className="spin" />{a.voxelProgress ? tr("Reading… {voxelProgress} values", { voxelProgress: a.voxelProgress.toLocaleString() }) : tr("Reading…")}</span></div>}
        {a.voxelError && <ImportNote of={a.voxelError} />}
        {voxelModels.map((v) => <BlockModelOne key={v.id} model={v} open={v.id === open} onOpen={(on) => setOpenId(on ? v.id : { closedAt: n })} onZoom={onZoom} />)}
        <FoldCard label={tr("Import")} open={!n || importing} onOpen={setImporting}>
          <div className="cp-body">
            <Squares items={[
              { id: "ubc", Icon: Grid3x3, label: tr("UBC mesh"), title: tr("Import a UBC-GIF tensor mesh: the .msh with its .mod / .con / .den, together"), disabled: a.voxelBusy, onClick: () => ubcInput.current.click() },
              { id: "csv", Icon: FileSpreadsheet, label: "CSV", title: tr("Import a block-model CSV: centroid, cell size, value (Datamine, Micromine, Surpac, Vulcan, Leapfrog)"), onClick: () => csvInput.current.click() },
              { id: "sgrid", Icon: Box, label: "GOCAD SGrid", title: tr("A GOCAD stratigraphic grid: select the .sg file together with its points file and its property files (names like model__points@@, model__Density@@)."), disabled: a.voxelBusy, onClick: () => sgridInput.current.click() }, // TASKS.csv #2726
            ]} />
            <small>{tr("Geosoft voxel (.geosoft_voxel) is not read: export it from Oasis montaj as a CSV.")}</small>
          </div>
        </FoldCard>
        {file(ubcInput, { accept: ".msh,.mesh,.mod,.con,.den,.sus,.res,.chg,.sen,.inv,.txt", multiple: true } /* .mesh / .inv: #4078 */, a.importUBC)}
        {file(csvInput, { accept: ".csv" }, (f) => a.importBlockModelCSV(f[0]))}
        {file(sgridInput, { multiple: true }, a.importSgrid)}
        {/* #5956 — the cell budget is here with no model too: it decides how a large file is read */}
        <AdvancedFold summary={tr("Fine-tune…")} data-fine-tune="block-models" changes={changedOf([budgetChange(voxelCellBudget), ...(n ? [["CSV column names", a.bmNames, "datamine"], ["Provenance notes", a.bmStamp, "auto"], ["Exports carry the other elements of a model's set", hasSet && a.bmWithSet, false]] : [])])}>
          <CellBudget />
          {n > 0 && <div className="cp-body" style={{ marginTop: 12 }}>
            <label className="bm-line" title={tr("The column names the CSV export writes for the block centres and sizes")}><span>{tr("CSV column names")}</span>
              <RowPick value={a.bmNames} onChange={(e) => a.setBmNames(e.target.value)} aria-label={tr("Block-model CSV column names")}>
                <option value="datamine">{tr("XC, YC, ZC, XINC… (Datamine, Vulcan, Surpac, Leapfrog)")}</option>
                <option value="micromine">{tr("EAST, NORTH, RL, _EAST… (Micromine)")}</option>
              </RowPick></label>
            <label className="bm-line" title={tr("The export's parameters and not-a-resource statement, as # lines above the CSV header or a text file in a .zip (Micromine, Datamine, Vulcan don't skip # lines).")}><span>{tr("Provenance notes")}</span>
              <RowPick value={a.bmStamp} onChange={(e) => a.setBmStamp(e.target.value)} aria-label={tr("Provenance notes")}>
                <option value="auto">{tr("automatic (beside the CSV for Micromine names)")}</option>
                <option value="inline">{tr("in the CSV (# lines above the header)")}</option>
                <option value="beside">{tr("beside the CSV (.zip with a _provenance.txt)")}</option>
              </RowPick></label>
            {hasSet && <label className="tl-switch" title={tr("A model estimated with other elements in one run exports their values as extra columns on the same blocks (CSV columns, VTK and OMF arrays)")}>{/* #3014 part c */}
              <span>{tr("Exports carry the other elements of a model's set")}</span><input type="checkbox" checked={a.bmWithSet} onChange={(e) => a.setBmWithSet(e.target.checked)} /></label>}
          </div>}
        </AdvancedFold>
      </div>
      {a.bmPending && <BlockModelMappingModal fileName={a.bmPending.fileName} headers={a.bmPending.headers} rows={a.bmPending.rows} numeric={a.bmPending.numeric} rowCount={a.bmPending.rows.length}
        guess={a.bmPending.guess} maxCells={a.effectiveMaxCells} onImport={a.importMappedBlockModel} onClose={() => a.setBmPending(null)} />}
    </>
  );
}
