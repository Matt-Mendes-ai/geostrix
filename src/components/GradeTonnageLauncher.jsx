// TASKS.csv #1577 (review #1497, Lawyers) — grade-tonnage was only behind a scale icon in the block models' list; 3D Modelling's Grade estimation
// pane, where the estimates are made, opens it too. Lists the grade estimates (GeoStrix's own and geoML), not a support index or a kriging
// variance, which are not grades. #3164 (part 2) — with it, the block calculator, once the project has a block model with cells.
// #5949 — one card: the model the table reads, and a square button for each.
import React, { useMemo, useState } from "react";
import { Calculator, Scale } from "./icons.js";
import { RowPick, Squares } from "./tileParts.jsx";
import { useStore } from "../lib/store.jsx";
import { lazyModal } from "../lib/lazyModal.jsx";
import { t as tr } from "../lib/i18n.js";
import { stampEpsg } from "../lib/provenance.js"; // TASKS.csv #2195
import { tonnageModels, openingModel, isGradeEstimate } from "../lib/tonnageModels.js"; // TASKS.csv #3594 — in lib, testable
import { metresOnlyDialog } from "../lib/metresOnlyLazy.js"; // TASKS.csv #5334

import NotOfferedGrades from "./NotOfferedGrades.jsx";
import { categoricalModels } from "../lib/geologyForward.js"; // TASKS.csv #5516
const GradeTonnageModal = lazyModal(() => import("./GradeTonnageModal.jsx"), metresOnlyDialog(() => tr("Grade-tonnage")));
const BlockCalculatorModal = lazyModal(() => import("./BlockCalculatorModal.jsx"));

export { isGradeEstimate };

export default function GradeTonnageLauncher() {
  const { voxelModels = [], project } = useStore();
  const models = useMemo(() => tonnageModels(voxelModels), [voxelModels]); // #3594: no density model
  const [id, setId] = useState("");
  const [open, setOpen] = useState(null); // "tonnage" or "calculator"
  if (!models.length && !voxelModels.some((m) => m.cells?.length)) return null;
  const key = (m) => String(m.id ?? m.name);
  const units = models.length ? [] : categoricalModels(voxelModels); // TASKS.csv #5516 — a model of rock units has no grade to tabulate: said, not only left out
  const model = models.find((m) => key(m) === id) || openingModel(models); // #3594: the latest set's primary element
  return (
    <div className="tl-card" data-estimation-models="">
      <div className="tl-field"><span>{tr("Block model")}</span>
        {models.length > 1 ? <RowPick value={key(model)} onChange={(e) => setId(e.target.value)} title={model.name} aria-label={tr("Block model for the grade-tonnage table")}>
          {models.map((m) => <option key={key(m)} value={key(m)}>{m.name}</option>)}
        </RowPick> : model && <b style={{ fontWeight: 600, overflowWrap: "anywhere", color: "var(--color-text)" }}><bdi>{model.name}</bdi></b>}
      </div>
      <Squares items={[
        model && { id: "tonnage", Icon: Scale, label: tr("Grade-tonnage"), title: tr("Tonnage and mean grade above a series of cut-offs (an exploration target, not a Mineral Resource)"), onClick: () => setOpen("tonnage") },
        { id: "calculator", Icon: Calculator, label: tr("Block calculator"), title: tr("A new block model from a formula over block models on the same blocks (calcined grade, a metal equivalent, a value per tonne)"), onClick: () => setOpen("calculator") }]} />
      {units.length > 0 && <NotOfferedGrades voxelModels={units} />}
      {open === "tonnage" && <GradeTonnageModal model={model} epsg={stampEpsg(project)} onClose={() => setOpen(null)} />}
      {open === "calculator" && <BlockCalculatorModal onClose={() => setOpen(null)} />}
    </div>
  );
}
