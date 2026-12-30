// TASKS.csv #5705 — the section a Cross-section sheet draws itself (lib/sectionSheetData.js), in the section window's Report look: saved on the
// picture's element, so it can be turned, recoloured and its boxes dragged on the page with the section window closed.
import React, { useMemo } from "react";
import SectionReport from "./SectionReport.jsx";
import { flipSectionSheet } from "../lib/sectionSheetData.js";
import { sectionEndNames } from "../lib/planSections.js";

// sectionSource: the project's section lines with their letters (planSectionSource)
export default function SectionFigure({ el, onMoveLabel = null, sectionSource = null }) {
  const opts = el.figureOpts || {};
  const shown = useMemo(() => (opts.flip ? flipSectionSheet(el.sheetData) : el.sheetData), [el.sheetData, opts.flip]);
  return (
    <SectionReport data={shown} svgRef={null} contacts={shown.contacts} textFont={shown.textFont || "'Exo 2', sans-serif"} labels={{ offsets: opts.offsets || {} }} onMoveLabel={onMoveLabel}
      sheet={{ w: el.figW, h: el.figH, fit: el.figFit, colour: opts.colour, marks: shown.marks, rocks: shown.rocks, results: shown.results, table: el.figTable, ends: el.letters === "project" ? { names: sectionEndNames(sectionSource, shown.section, el.sectionTabId, el.leftFirst) } : null /* #6046 */, names: opts.names || shown.names /* #5858 */ }} />
  );
}
