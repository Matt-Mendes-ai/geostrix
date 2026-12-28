// TASKS.csv #4070 part 5 — the StrixViewer tab (the Basic path): the audit (live on Harry and WA lode gold, 1366 x 768) found the loaded sidebar already short (about 300
// words, the layer rows are one line each), so the work is where words and controls pile up: the Fence series and Section-by-coordinates panes as steps, Best intercepts'
// rarer settings and Data QC's thresholds behind closed folds (and Data QC's row buttons in one line, they ran over the next row), the sidebar's long notices as two lines,
// the layer menu's six exports in one closed group, and the empty card's sample buttons and the shared empty-state button on the gold primary.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { viewerSource } from "./helpers/viewerSource.mjs"; // TASKS.csv #5945

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const reachable = (src, list, who) => assert.deepEqual(list.filter((k) => !src.includes(k)), [], who);

test("Fence series: the azimuth, width and area as the question, Generate as the action, the explanation in Fine-tune; Section by coordinates: four numbers, Open section as the action", () => {
  const v = viewerSource();
  assert.match(v, /<StepPane column id="fence" label=\{tr\("Fence series \(parallel sections\)"\)\}/);
  assert.match(v, /<StepPane column id="sectionCoords" label=\{tr\("Section by coordinates"\)\}/);
  assert.ok(v.includes('key: "fence"') && v.includes('key: "section"'));
  assert.match(v, /label: tr\("Generate"\), onClick: generate,/); assert.match(v, /generate=\{generateSliceSeries\}/);
  assert.match(v, /label: tr\("Open section"\), onClick: openTypedSection/);
  assert.match(v, /data-fine-tune="fence"/);
  assert.match(v, /data-fine-tune="sectionCoords"/);
  reachable(v, ["setAzimuth={setSliceSeriesAzimuth}", "setWidth={setSliceSeriesWidth}", "<FenceOptions", "setTypedSection(", "Cut the drilling into equal-width parallel sections", "Buffer {sectionCorridor} m (set on the section tool)"], "section panes");
});

test("Best intercepts: the element, unit, cut-off, dilution and length first; the higher cut-off, top cut, weighting, metal equivalent, extra elements, true width, host unit and QC samples in one closed fold", () => {
  const b = read("src/components/BestIntercepts.jsx"), f = b.indexOf('<AdvancedFold summary={tr("Fine-tune…")} data-fine-tune="best-intercepts"');
  assert.ok(f > 0, "the fold");
  for (const k of ['tr("Element")', 'tr("Cut-off ({unit})"', 'tr("Min length (m)")', "setMinLength("]) assert.ok(b.indexOf(k) > 0 && b.indexOf(k) < f, `${k} is first`);
  const fold = b.slice(f, b.indexOf('tr("Hole contains")'));
  for (const k of ["setIncludeQAQC(", "setWeightBy(", "setMeqOn(", "toggleExtraSymbol", "setPlane(e.target.checked", "setDomainLayer(", 'tr("Host domain")', 'tr("True width")', 'tr("Also show:")', 'tr("Including at', 'tr("Top cut', 'tr("Min grade']) assert.ok(fold.includes(k), `${k} is in the fold`);
  assert.ok(b.includes("setPlane(e.target.checked") && b.includes("setMeqOn(") && b.includes("toggleExtraSymbol"), "the settings are still there");
  assert.ok(b.indexOf('tr("Hole contains")') > f, "the results (hole filter, table) follow the fold");
});

test("Data QC: the thresholds live in the Limits fold (#5779), the row's Table / Find / Checked in one line, every control still reachable", () => {
  const d = read("src/components/DataQCModal.jsx");
  reachable(d, ["applyDensity(", "setDoglegWarn(", "snapToTerrain", "requestCollarZFromTerrain", "exportIssues", "onClick: check", "toggleChecked(issue)", "openDataTable(", "onZoomHole(issue.holeId)"], "Data QC");
  assert.match(d, /display: "flex", gap: 6, flexShrink: 0, alignItems: "center"/, "the row buttons side by side");
  assert.doesNotMatch(d, /flexDirection: "column", gap: 2, flexShrink: 0, justifyContent: "center"/, "no column of three buttons in a 52 px row");
});

test("Recent messages: a long notice is two lines, its full text in the tooltip and on a click; a short one as before", () => {
  const n = read("src/modules/viewer/NoticeLine.jsx"); // the list is in it too (#5952)
  assert.match(n, /LONG_NOTICE = 140/);
  assert.match(n, /WebkitLineClamp: 2/);
  assert.match(n, /title: open \? undefined : String\(text\)/);
  assert.match(n, /<NoticeLine key=\{i\} text=\{noticeText\(n\)\} error=\{noticeLevel\(n\) === "error"\}( more=\{n\?\.more\})?( action=\{n\?\.action\})? \/>/); // action: #5253
  assert.ok(n.includes("copyText(notices.map(noticeText).join"), "Copy still takes the whole text");
});

test("the layer menu: the six exports are one closed Export group, Inspect / edit table and the group items stay in the menu", () => {
  const v = viewerSource(), g = read("src/modules/viewer/ContextGroup.jsx");
  const a = v.indexOf('<ContextGroup label={tr("Export")}>'), z = v.indexOf("</ContextGroup>", a);
  assert.ok(a > 0 && z > a);
  const body = v.slice(a, z);
  for (const k of ["Export Shapefile (.zip)…", "Export GeoPackage (.gpkg)…", "Export DXF (.dxf)…", "Export GOCAD (.vs / .pl)…", "Export CSV table (imports back)…", "Export all drillhole tables (.zip of CSV)…"]) assert.ok(body.includes(k), k);
  assert.ok(v.indexOf('tr("Inspect / edit table…")', z) > z, "Inspect / edit is outside the group");
  assert.match(g, /useState\(false\)/, "closed until asked for");
});

test("the start screen and the empty cards: the gold primary is the role class (#5706: New project; the sample's button is plain); no own blue", () => {
  const s = read("src/modules/viewer/SampleList.jsx"), e = read("src/components/EmptyState.jsx"); // #4094: the table's one gold button opens the selected sample
  assert.match(s, /className="gs-btn" data-sample-open=""/);
  assert.match(read("src/modules/viewer/EmptyViewerBody.jsx"), /className="gs-btn gs-btn--primary gs-start-new" data-start-open=""/);
  assert.doesNotMatch(s + e, /2f6f9f|2a6291/);
  assert.match(e, /<button className="gs-btn gs-btn--primary" onClick=\{onAction\}/);
});

test("the new strings are in every language", () => {
  for (const lang of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(read(`src/locales/${lang}.json`));
    for (const k of ["Thresholds…", "Where is the section?", "Which sections?"]) assert.ok(d[k], `${lang}: ${k}`);
  }
});
