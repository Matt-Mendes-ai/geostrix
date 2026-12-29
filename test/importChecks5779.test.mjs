// TASKS.csv #5779 — the import dialog is one screen: every question, warning and check it had stays in sight (none under Fine-tune), and Import is
// disabled for the same reasons. The list: Review data/App look 2026-12/group1/IMPORT_CHECKLIST.md (its numbers are used below).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const m = readFileSync(new URL("../src/components/ImportMappingModal.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const flow = m.slice(m.indexOf("  const flow = ["), m.indexOf('  const heading = tr("Import {fileName}"'));
const fold = flow.slice(flow.indexOf("<AdvancedFold"), flow.indexOf("</AdvancedFold>"));
const seen = flow.slice(0, flow.indexOf("<AdvancedFold"));

const inSight = {
  1: "modal.pointDensity && (", 2: "{perHole && (", 3: 'aria-label={tr("Custom layer name")}', 4: "{replaceInfo && (", 5: "onClick={asOwnLayer}", 6: "numericCodes(",
  7: "modal.valueGuess?.numeric", 8: "!modal.valueGuess.numeric", 9: "modal.keepBlankCodes", 10: "modal.companionsOff", 11: "columnHasNoNumbers(", 13: "the names looked for are {names}",
  14: 'tr("Add to Map layers")', 15: 'tr("Add to Outcrop structures")', 16: 'tr("Add to surface samples")', 17: 'tr("Import as survey stations")', 18: 'tr("What is this?")',
  19: "<DegreesLine", 20: "<CollarElevationChoice", 21: "modal.recoveryCalcOff", 22: "<CoordSetsNote", 23: "<LogChannelsBox", 24: "<MineralPercentBox",
  25: "{rowsUp && rowFilterPart}", 26: "{densityDoubt &&", 27: "modal.mapCollarIds", 28: "modal.dropUncollared", 29: "<SourceCrsField", 30: 'tr("Alteration style")',
  31: "{dipWhy && <div", 32: 'tr("Top-of-hole line")', 34: "{unitsUp && unitRows}", 35: "modal.azimuthToolsCol && !modal.azimuthRefFrom", 36: 'data-need="date"', 38: 'tr("Not in the file: choose one.")',
};

test("#5779 nothing Import asks or warns about is under the fold", () => {
  assert.ok(fold.length > 0);
  for (const [n, mark] of Object.entries(inSight)) {
    assert.ok(seen.includes(mark), `${n}: ${mark} is in sight`);
    assert.ok(!fold.includes(mark), `${n}: ${mark} is not under the fold`);
  }
  for (const n of ["azimuthRefShare", "azimuthRefAlso", "azimuthRefFrom", "trueTurn != null", "crsUnset && (modal.azimuthRef"]) assert.ok(seen.includes(n), `35 / 36: ${n}`);
});

test("#5779 the units lines and the depth hint move into the amber box when there is something to say or ask (12, 33, 34)", () => {
  assert.ok(m.includes("const unitsUp = unitsShown && !!(unitsText || hintShows || unitsAsked);"));
  const rows = m.slice(m.indexOf("const unitRows = unitsShown && ("), m.indexOf("const gridFit"));
  for (const k of ["data-units-line", "depthHintText(modal.depthUnitHint)", 'data-need="units"']) assert.ok(rows.includes(k), k);
  assert.ok(fold.includes("{!unitsUp && unitRows}"), "only an unasked, unsaid unit is under the fold");
});

test("#5779 the row filter is in sight whenever it leaves rows out (25); the mine grid and shift open the fold (37)", () => {
  assert.ok(m.includes('const preset = useMemo(() => defaultRowFilter(modal.headers, allRows, { qc: modal.target !== "assays" })') && m.includes("const rowsUp = modal.rowFilter !== undefined || !!preset || !!zeroRows;")); // one scan per table: #5821
  assert.ok(fold.includes("{!rowsUp && rowFilterPart}"));
  assert.ok(flow.includes("open={modal.localGridOn || !!modal.zShift || undefined}"));
});

test("#5779 Import is disabled for the same reasons as before", () => {
  assert.ok(m.includes("const blocked = missingRequired.length > 0 || needsDate || needsNorth || importCount(modal) === 0;"));
  assert.ok(m.includes("disabled: blocked || unitsAsked"));
  assert.ok(m.includes("if (degreesText(degrees)) importPrimary.disabled = true;"));
});
