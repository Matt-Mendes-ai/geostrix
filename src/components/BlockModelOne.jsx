// TASKS.csv #5944 / #5689 — one block model's card with all it needs from the store, for a list that has only the model: the Block models panel, and the Model tab of 3D Modelling's side panel.
// says: what the card's own actions answer (values onto the holes, a terrain) under it, where no panel head shows it; extra: what stands before its eye (the mark that its assays changed, unless a list passes its own); onMenu: its right-click menu
import React from "react";
import BlockModelCard from "./BlockModelCard.jsx";
import AssayStaleBadge from "./AssayStaleBadge.jsx";
import DrawnWrongNote from "./DrawnWrongNote.jsx";
import { ImportNote } from "./paneParts.jsx";
import { modelFrame, useBlockModelActions } from "./blockModelActions.js";
import { useStore } from "../lib/store.jsx";
import { requestModuleAction } from "../lib/menuRequests.js";
import { stampEpsg } from "../lib/provenance.js";

export default function BlockModelOne({ model, open, onOpen, onZoom = null, onMenu, extra = null, says = false, linked = true }) {
  const { project, goToModule, voxelModels, updateVoxelModel, removeVoxelModel } = useStore(), a = useBlockModelActions(); // its choices and messages are the project's: the same in every list
  const toShell = (m, opts = {}) => { if (!onZoom) goToModule("viewer"); requestModuleAction("voxel-shell", { id: m.id, model: m, largestOnly: !!opts.largestOnly }); }; // #1780; largestOnly: #1840; #5955 — a list with a zoom stands beside the 3D view already (3D Modelling): it stays there
  const toNewer = (m) => { goToModule("modelling"); requestModuleAction("open-pane", { pane: "newerHoles", ask: ["newer", m.id] }); }; // TASKS.csv #6117
  return (
    <div data-model-row={model.id} onContextMenu={onMenu}>
      <DrawnWrongNote of={model} />{/* #5393 */}
      <BlockModelCard open={open} onOpen={onOpen} extra={extra ?? <AssayStaleBadge params={model.params} />} linked={linked} withSet={a.bmWithSet} /* #3014 part c */ epsg={stampEpsg(project)} /* #1052 */ others={voxelModels} /* #1808 */ model={model}
        onUpdate={updateVoxelModel} onRemove={removeVoxelModel} onNewer={toNewer} onEvaluate={a.evaluateOnHoles} onExportPackage={a.exportModelPackage} onShell={toShell} onTerrain={a.terrainFromModelTop} /* #1806 */
        onReciprocal={a.reciprocalCopy} /* #3809 */ getEpsg={() => modelFrame(project)} /* #1021, #5304 */ csvNames={a.bmNames} stampChoice={a.bmStamp} onZoom={onZoom} />
      {says && open && a.voxelError && <ImportNote of={a.voxelError} />}
    </div>
  );
}
