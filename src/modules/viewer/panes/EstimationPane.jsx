// TASKS.csv #4070 — the Grade estimation pane of 3D Modelling, moved out of ModellingPanes.jsx. #5949 — in cards: the estimate, then the two tools on the
// assays (the variogram is read before a search radius or an anisotropy is chosen, #147), then those on a block model; nothing behind a fold.
import { retryLazy } from "../../../lib/lazyRetry.js";
import GradeTonnageLauncher from "../../../components/GradeTonnageLauncher.jsx";
import { Activity, Calculator, FileBarChart2, Ruler } from "../../../components/icons.js";
import StepPane from "../../../components/StepPane.jsx";
import { Squares } from "../../../components/tileParts.jsx";
import { t as tr } from "../../../lib/i18n.js";
import { Suspense } from "react";
import { metresOnlyDialog } from "../../../lib/metresOnlyLazy.js"; // TASKS.csv #5334
import { muted } from "./paneParts.jsx";

const GradeThicknessModal = retryLazy(() => import("../../../components/GradeThicknessModal.jsx"), metresOnlyDialog(() => tr("Grade × thickness"))); // TASKS.csv #2419

export default function EstimationPane({ assayElements, assays, collars, gtOpen, layers, modelArea, paneHeader, setGradeEstOpen, setGtOpen, setVariogramOpen, survey, toolPane, visibleHoles }) {
  const none = !assayElements.length, why = none ? tr("No assays loaded") : null;
  return (<>
{toolPane === "gradeEst" && (<>
        {paneHeader("Grade estimation", Calculator, "model", true /* #4070 */)}
        <StepPane column id="estimation" label={tr("Grade estimation")}
          steps={[
            { key: "estimate", label: tr("Estimate"), body: <div style={{ ...muted, fontSize: "var(--font-size-sm)" }}>{tr("Fills a block model from assays: nearest neighbour, inverse distance, moving least squares or kriging.")}</div> },
          ]}
          needsMetres action={{ label: tr("Estimate grade into block model…"), onClick: () => setGradeEstOpen(true), disabled: none, title: why || undefined, icon: <FileBarChart2 size={14} style={{ flexShrink: 0 }} /> }} />
        {gtOpen && <Suspense fallback={null}><GradeThicknessModal assays={assays} assayElements={assayElements} collars={collars} survey={survey} layers={layers} inArea={modelArea === "checked" ? (id) => visibleHoles?.[id] !== false : null} /* #3016 */ onClose={() => setGtOpen(false)} /></Suspense>}
        <div data-tiles="" style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
          <Squares items={[
            { id: "variogram", Icon: Activity, label: tr("Variogram"), title: why || tr("Variogram / spatial continuity"), disabled: none, onClick: () => setVariogramOpen(true) },
            // TASKS.csv #2419 — grade × thickness per hole and its plan estimate: a thin flat body, lighter than a block model
            { id: "thickness", Icon: Ruler, label: tr("Grade × thickness"), title: why || tr("Per hole, thickness and grade × thickness from the intercepts; graduated on a plan, estimated in 2D and contoured at a GT cut-off you choose"), disabled: none, onClick: () => setGtOpen(true) }]} />
          <GradeTonnageLauncher />{/* TASKS.csv #1577, #3164 */}
        </div>
        </>)}
  </>);
}
