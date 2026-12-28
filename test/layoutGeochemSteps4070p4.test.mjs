// TASKS.csv #4070 part 4 — the Layout and Geochem side panels (steps; one screen since #5779) (viewport, drill plan, legend, depth and section scale, calculated element,
// soil grid). The reachable set of each: every tool and setting the panel offered before the steps is still in it (a step, the Result step, a fold).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const layout = read("../src/modules/LayoutModule.jsx");
const geochem = read("../src/modules/GeochemModule.jsx");
const grid = read("../src/components/SampleGridPanel.jsx");
const missing = (text, list) => list.filter((k) => !text.includes(k));

test("Layout viewport: View and Scale on one screen with Refresh as the one primary, a Result in numbers, the rest in Fine-tune", () => {
  assert.match(layout, /<StepPane key=\{sel\.id\} id="layout-viewport" column label=\{tr\("Viewport"\)\}/);
  for (const k of ['key: "view"', 'key: "scale"']) assert.ok(layout.includes(k), k);
  assert.match(layout, /<AdvancedFold data-fine-tune="viewport" [^\n]*changes=/); // #5286: the Advanced fold
  assert.deepEqual(missing(layout, ["onCentre", "onEnter", "onFit", "onFitAll", "onLiveView", "onSyncNorth", "onSyncScaleBar",
    'aria-label={tr("Fixed plot scale denominator")}', 'aria-label={tr("Plot scale")}', 'aria-label={acrossLabel(tr("Grid spacing (m)"))}']), []);
});

test("Layout drill plan: scale, holes and colour on one screen, with the hole counts as numbers", () => {
  assert.match(layout, /<StepPane key=\{sel\.id\} id="layout-drillplan" column label=\{tr\("Drill plan"\)\}/);
  for (const k of ['key: "frame"', 'key: "holes"', 'key: "colour"']) assert.ok(layout.includes(k), k);
  assert.match(layout, /<AdvancedFold data-fine-tune="drillplan" [^\n]*changes=/); // #5286
  assert.deepEqual(missing(layout, [tr1("Fit the holes"), tr1("Turn the frame"), tr1("Turn the frame and the page"), tr1("Fill the page"), tr1("Holes containing"),
    tr1("{n} of {total} holes"), tr1("Labelled"), tr1("With a leader"), tr1("No room for a label"), "<DrillPlanColourControls "]), []);
});

test("Layout legend: its source in the head, its size in the place row, the rows in one card; the key's lines and title are still editable", () => {
  assert.match(layout, /<select className="tl-source" value=\{planOfLegend \? /);
  assert.match(layout, /legend \? free\("W", tr\("Legend width \(mm\)"\), "w", 20\)/);
  assert.match(layout, /data-step-pane="layout-legend"/);
  assert.deepEqual(missing(layout, ['aria-label={tr("Key title")}', 'aria-label={tr("Key note")}', tr1("Add row"), tr1("Edit the key's lines")]), []);
});

test("Geochem calculated element: one card (#5779, its own file since #5949), Add is the primary, × closes it, the units question stands beside the formula, and the notes stay", () => {
  const calcCard = read("../src/components/GeochemCalcElement.jsx");
  assert.match(calcCard, /<SideCard data-calc-form=""[^>]*>\s*<CardHead title=\{tr\("Calculated element"\)\} page="calc-element" onClose=\{\(\) => setCalc\(null\)\} \/>/);
  assert.match(calcCard, /className="gs-btn gs-btn--primary gs-btn--block"[^\n]* data-calc-add="" onClick=\{add\}/);
  assert.match(calcCard, /<MoreFold data-fine-tune="calc" /);
  assert.match(calcCard, /, mixed = !presetUnitsFor\(calc\.preset, calc\.expr\) && mixedUnitReads\(calc\.expr, calcEls\)/);
  assert.deepEqual(missing(calcCard, ['aria-label={tr("Calculated element formula")}', 'aria-label={tr("Calculated element name")}', 'aria-label={tr("Unit of the calculated element")}',
    'aria-label={tr("Preset")}', '<Segmented fill label={tr("Data source")}', "EquivalentBuilder", "calc.readPpm", "setCalc(null)"]), []);
  // the form's controls fit the sidebar: no intrinsic-width overflow (a long preset name pushed a horizontal scrollbar)
  assert.match(calcCard, /aria-label=\{tr\("Preset"\)\}/);
  for (const label of ["Preset", "Calculated element formula", "Calculated element name"]) {
    const at = calcCard.indexOf(`aria-label={tr("${label}")}`);
    assert.match(calcCard.slice(Math.max(0, at - 220), at + 220), /style=\{(?:box|\{ \.\.\.box,)/, label); // paneParts.jsx box: width 100 %
  }
});

test("Geochem soil grid: one form (#5779), Grid to raster is the primary, the last run's samples and cells under it", () => {
  assert.match(grid, /<CardHead title=\{tr\("Grid to raster"\)\} page="grid-element" onClose=\{\(\) => setOpen\(false\)\}/);
  assert.doesNotMatch(grid, /StepPane/);
  assert.match(grid, /gs-btn--primary" data-grid-run="" data-mcp="sample-grid-run" onClick=\{run\} disabled=\{!!busy\}/);
  assert.match(grid, /\{done && <div key=\{done\.key\} data-grid-result=""><Figures /);
  assert.deepEqual(missing(grid, ["setDone", 'tr("Element")', 'tr("Medium")', 'tr("Gridding method")', 'tr("Cell (m)")', 'tr("Tension")', 'tr("Power")', 'tr("Blank beyond (m)")', "Interpolate log10 of the values", "Cells with a value", "Cells in the grid", 'tr("Cell size")']), []);
});

test("#5779 Geochem's side panel: an Assays card and a Surface samples card, with everything the panel had; with nothing loaded it says so as before", () => {
  const i = geochem.indexOf('<SideCard data-assays-card="">'), j = geochem.indexOf('<SideCard data-surface-card="">'), assaysCard = geochem.slice(i, j), surfaceCard = geochem.slice(j, geochem.indexOf("</SideCard>", j));
  assert.ok(i > 0 && j > i);
  for (const k of ["headerCounts(headCounts)", 'openDataTable({ source: "assays" })', "filesOpen && assays.length > 0 && <AssayRemovePanel", "staleCalcs.length > 0", "onClick={recalcStale}", "Classifications are a first pass."]) assert.ok(assaysCard.includes(k), k);
  for (const k of ["{surfaceSamples} samples", "mediaCounts.map(", "<SampleGridPanel "]) assert.ok(surfaceCard.includes(k), k);
  assert.match(geochem, /\{!assays\.length && !surfaceSamples\.length \? \(<>[\s\S]{0,900}Or drag a CSV or Excel file anywhere here\./);
});

test("a pane with no header of its own has a ? at the end of its step bar, and the page it opens holds its fields", async () => {
  const sp = read("../src/components/StepPane.jsx");
  assert.match(sp, /openHelp\(helpPage\)/);
  assert.match(sp, /data-step-help=\{helpPage\}/);
  const { pageById } = await import("../src/help/content.js");
  const layoutPage = pageById("layout"), calcPage = pageById("calc-element"), gridPage = pageById("grid-element"); // #4332: Calc. element and Grid an element have their own pages
  assert.ok(layoutPage && calcPage && gridPage, "the pages exist");
  const names = (p) => (p.fields || []).map((f) => f.name);
  for (const k of ["Viewport: View, Scale, Refresh", "Legend: source, columns, rows", "Drill plan: Scale, Holes, Colour", "Table: Rows, Columns, Text"]) assert.ok(names(layoutPage).includes(k), k);
  for (const k of ["Formula", "Name"]) assert.ok(names(calcPage).some((n) => n.startsWith(k)), k);
  for (const k of ["Element", "Method"]) assert.ok(names(gridPage).some((n) => n.startsWith(k)), k);
  assert.match(read("../src/components/layoutPanelParts.jsx"), /PanelHead\(\{[^\n]*helpPage = "layout" \}\)/); // #5779 — one ? in the head of whatever is selected
  const card = read("../src/components/GeochemSideCard.jsx"); // #5779: the two forms are cards, with the same page behind their "?"
  assert.match(card, /<DialogHelpCard lines=\{lines \|\| \[\]\} page=\{page\} \/>/);
  assert.match(read("../src/components/GeochemCalcElement.jsx"), /page="calc-element"/);
  assert.match(grid, /page="grid-element"/);
});

test("the new strings are in every language", () => {
  for (const lang of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(read(`../src/locales/${lang}.json`));
    for (const k of ["What is it?", "What is it called?", "Fine-tune…", "Look", "Where room", "Reload", "Follows", "From the drill plan"]) assert.ok(d[k], `${lang}: ${k}`);
  }
});

function tr1(s) { return `tr("${s}"`; }
