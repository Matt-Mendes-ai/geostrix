// TASKS.csv #6091 (Matt, 2026-12-30: "Build as drawn") — Layout's panel of a project report table: whether the project changed since the report was made, and "Make it again". The page never changes by
// itself: it may be edited, or sent already.
import React, { useMemo } from "react";
import { useStore } from "../lib/store.jsx";
import { t as tr } from "../lib/i18n.js";
import { askChoice } from "../lib/confirmDialog.js";
import { reportKey } from "../lib/reportSheet.js";
import { Note } from "./layoutPanelParts.jsx";
import { useAssayStamp } from "./useAssayStamp.jsx";
import { reportFacts, reportBasis, outdated, outdatedNow, makeAgain } from "./reportFacts.js";

const changedText = () => tr("The report is out of date."), againText = () => tr("Make it again");

// kept: what the panel says of a copy that is up to date
export default function LayoutReportAgain({ table, kept }) {
  const store = useStore(), { project, collars, generatedSurfaces, voxelModels, plannedHoles, layoutPages } = store, stamp = useAssayStamp(store.assays), run = reportKey(table)?.run;
  const facts = useMemo(() => reportFacts({ project, collars, generatedSurfaces, voxelModels, plannedHoles }, stamp), [project, collars, generatedSurfaces, voxelModels, plannedHoles, stamp]);
  const changed = useMemo(() => !facts.unsure && outdated(layoutPages, reportBasis(facts)).some((r) => r.run === run), [facts, layoutPages, run]);
  if (!run || (table.basis && !changed)) return <Note>{kept}</Note>;
  return (<>
    {changed && <Note warn role="note">{changedText()}</Note>}
    <button type="button" className={`gs-btn gs-btn--block tl-btn${changed ? " gs-btn--primary" : ""}`} disabled={facts.unsure} onClick={() => makeAgain(store, facts, [run])}>{againText()}</button>
  </>);
}

// asked when these pages are exported -> true: export; false: not now. "Make it again" makes it and calls again(): the export starts over with the new pages
export async function reportsAllow(store, pages, again) {
  const old = await outdatedNow(store, pages); if (!old) return true;
  const said = await askChoice(changedText(), [{ label: tr("Cancel"), value: null }, { label: tr("Export as is"), value: "old" }, { label: againText(), value: "new", primary: true }]);
  if (said === "new") { makeAgain(store, old.facts, old.runs); again(); }
  return said === "old";
}
