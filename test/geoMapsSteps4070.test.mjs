// TASKS.csv #4070 part 2 (side 2) — the Geophysics and Maps panes the audit ranked worst, as steps (Matt's layout C): DC / IP line, Mag / gravity inversion,
// the point survey pane (Magnetics, Gravity, Radiometrics, Point survey), Project CRS, A layer, EM and Terrain. The Geophysics panels are cards with no step bar since #5779 / #5947; each has its main action as the one gold
// primary, and every setting and tool it had before is still in it (a card, Fine-tune or a fold), so nothing was lost in the move. Pure: reads the source.
import { moved } from "./helpers/panelSource.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // #5947

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const missing = (src, list) => list.filter((k) => !src.includes(k));

test("DC / IP line (cards since #5779): the line and its place, the fit -> Invert, the result in numbers; the rest in Fine-tune, the 3D tools in a card", () => {
  const s = read("components/DcipPanel.jsx");
  assert.match(s, /<CardPane id="dcip" label=\{tr\("DC \/ IP line"\)\}/);
  for (const k of ['key: "line"', 'square("place"', 'key: "fit"']) assert.ok(s.includes(k), k);
  assert.match(s, /action=\{file \? \{ label: running \? tr\("Inverting…"\) : tr\("Invert"\), onClick: \(\) => run\(\), disabled: running/);
  assert.match(s, /<AdvancedFold summary=\{tr\("Fine-tune…"\)\} data-fine-tune="dcip" changes=\{fineChanged\} note=/);
  assert.match(s, /moreOpen = more\.open \?\? !file;/); // open before a line is read: they are ways in too
  const m = read("components/DcipMoreTools.jsx");
  assert.match(m, /<FoldCard label=\{tr\("Merge lines, 3D arrays"\)\} [^\n]*data-more-dcip="" open=\{open\} onOpen=\{setOpen\}>/);
  assert.deepEqual(missing(m, ["<DcipMergePanel", "<Dcip3dPanel", "<Dcip3dArrayPanel"]), []);
  assert.deepEqual(missing(s, ["onFiles(e.target.files)", "onUbcFiles(e.target.files)", "loadSaved(v)", "removeDcipLine(cur.id)", "setMapping(m)", "errKind: e.target.value", "keepLine()",
    "onStationFile(e.target.files[0])", "applyStations(stationFile", "setPt(sk", "setPt(xk", "setPt(yk", "positions: e.target.value", "scale: (v == null", "ground: (v == null", "cell: (v == null",
    "depth: (v == null", "pct: (v == null", "floor: (v == null", "ipPct: (v == null", "ipFloor: (v == null", "geomFactor: e.target.value", "[cutKey]: (v == null", "doi: e.target.checked",
    "voxObserved: e.target.checked", "voxExtrapolated: e.target.checked", "cancelInversionJob()", "addUbcSection", "<DcipMoreTools", "<SectionResult", "<Pseudosection",
    "not seen by the data"]), []);
});

test("DC / IP Result: the data's reach is the median depth the support still sees per column (columnReach returns { cols, median }, not an array)", async () => {
  const { dataReachM } = await import("../src/lib/dcip.js");
  // two made-up columns of three 10 m cells: the support passes down to the middle cell in one, to the bottom in the other
  const cells = { s: [0, 0, 0, 10, 10, 10], z: [-5, -15, -25, -5, -15, -25], dz: [10, 10, 10, 10, 10, 10], support: [0.5, 0.1, 0.001, 0.5, 0.4, 0.3] };
  assert.equal(dataReachM(cells, 0.02), 25); // 20 m and 30 m
  assert.equal(dataReachM({ ...cells, support: undefined }, 0.02), 30); // an imported section has no support: every cell passes
  assert.equal(dataReachM({ ...cells, support: cells.support.map(() => 0) }, 0.02), null); // nothing seen
  assert.match(read("components/DcipPanel.jsx"), /const reachM = last\?\.result\?\.cells \? dataReachM\(observedResult\(last\.result\)\.cells, sectionCut\(last\.result, opts\)\) : null;/);
});

test("Mag / gravity inversion (cards, #5779): Survey, Earth's field (magnetics), Fit -> Invert; mesh, base level and the rest in Fine-tune; the forward models in a second tab", () => {
  const s = read("components/InversionPanel.jsx");
  assert.match(s, /<CardPane [^\n]*id="inversion" label=\{paneName\}/);
  for (const k of ['key: "data"', 'key: "field"', 'key: "fit"']) assert.ok(s.includes(k), k);
  assert.match(s, /\{ label: tr\("Invert"\), onClick: runInversion, disabled: off \|\| !!invertBlocked/);
  assert.match(s, /<AdvancedFold summary=\{tr\("Fine-tune…"\)\} data-fine-tune="inversion" note=\{[^\n]*changes=/);
  assert.match(s, /\(tab \|\| \(allRows\.length \? "inversion" : "forward"\)\) === "forward"/); // a drill-only project's way in: the planned grid
  assert.deepEqual(missing(s, ["setSurvey(v)", "setMethod(k)", "setConfirmed(e.target.checked)", "setZMode(v)", '["sensor", tr(', '["ground", tr(', '["drape", tr(', "setArea((p)", "setSensorHeight(", "setZDatum",
    "setThin(", "computeIgrf", "setField((p)", "setUnc((p)", "setMesh((p)", "octree: { ...p.octree", "setBaseLevel(", "setMagModel(", "setRegStyle(", "setDh((p)", "setAdv((p)", "groundFromStations",
    "groundToProject", 'doPlan("inversion")', "setPlanned((p)", "setPlate((p)", "runForward", "nearestOrientation", "setGeo({ modelId: v })", "<GeologyCard g={geology}", "runGeoForward", "setSub(id)", "cancelInversionJob()", "<FitView",
    "<StructFitPanel"]), []);
});

test("Point survey (Magnetics / Gravity / Radiometrics): the cards Survey, Colours, Grid with Generate raster the gold primary; spatial analysis and the holes in a card of their own (#5947)", () => {
  const s = geophysicsSource();
  assert.match(s, /<CardPane id="points" label=\{tr\("Point survey"\)\}/);
  for (const k of ['key: "survey"', 'key: "colours"', 'key: "grid"']) assert.ok(s.includes(k), k);
  assert.match(s, /className="gs-btn gs-btn--primary gs-btn--block" [^\n]*data-mcp="grid-run" onClick=\{\(\) => runSurveyGrid\(g\)\}>\{tr\("Generate raster"\)\}/);
  assert.match(s, /<FoldCard label=[^\n]*\{tr\("Spatial analysis, values along the holes…"\)\}[^\n]*data-more-points="">/);
  assert.ok(s.includes('const idwRows = useMemo(() => (geoPane === "points" ? rows.filter('), "the Grid step is always there");
  assert.deepEqual(missing(s, ["fileInput.current.click()", "xyzInput.current.click()", "setGeophysSourceEpsg(", "confirmImportXYZ()", "setLegendSurvey(v)", 'ptsLegendUpdate("geophys_pts"',
    "<VoxelLegendEditor", 'replaceLayer("geophys_pts", [])', "setSpatialOpen(true)", "setHoleOpen(", "convertAgl(key, g)", "runLevelGrids(g)", "setMethodHint(null)"]), []);
});

test("Project CRS and A layer: one question each, the picker first, the change the gold primary; the mine grid beside a chosen CRS in a fold", () => {
  const s = read("modules/CartographyModule.jsx");
  assert.match(s, /<StepPane id="crs" label=\{tr\("Project CRS"\)\}/);
  assert.match(s, /<StepPane id="layer" label=\{tr\("Reproject a layer"\)\}/); assert.match(s, /<StepPane id="file" label=\{tr\("Reproject a file"\)\}/);
  assert.match(s, /project\.epsg && <React\.Suspense fallback=\{null\}><MineGridPanel \/>/); assert.match(read("components/MineGridPanel.jsx"), /<details data-more-minegrid=""/); // #5779: its own head folds it
  assert.ok(s.indexOf("<LocalGridPanel />") < s.indexOf('<StepPane id="crs"'), "with no CRS yet, keeping a local grid is a way in: on top");
  assert.match(s, /className="gs-btn gs-btn--primary gs-btn--block tl-btn" disabled=\{busy\} onClick=\{moveAll\}/);
  assert.deepEqual(missing(s, ["setNewCrs", "setRotate(e.target.checked)", "onClick={setOnly}", "moveObject", "onChange={setObjKey}", "setObjFrom("]), []);
});

test("EM: the four kinds as cards, each with its Help page (#5947)", () => {
  const s = geophysicsSource();
  assert.match(s, /data-step-pane="em" role="group" aria-label=\{tr\("Which kind of EM survey\?"\)\}/);
  assert.deepEqual(missing(s, ['["tem", ', '["bhem", ', '["fdem", ', '["points", ', 'if (kind === "points") setMethodHint("tem"); setGeoPane(kind);', "onClick={() => open(kind)}", "openHelp(help)"]), []);
});

test("Terrain: where the ground comes from, Fetch the gold primary; the source CRS, crop, online source and detail in Fine-tune", () => {
  const s = geophysicsSource();
  assert.match(s, /<StepPane id="terrain" label=\{tr\("Terrain"\)\} tiles steps=\{\[\{ key: "terrain"/); assert.match(s, /className="gs-btn gs-btn--primary gs-btn--block"[^\n]*\n\s+onClick=\{openSrtmPicker\}/);
  assert.match(s, /<AdvancedFold summary=\{tr\("Fine-tune…"\)\} note=\{[^\n]*data-fine-tune="terrain" changes=/);
  const fine = s.slice(s.indexOf('data-fine-tune="terrain"'), s.indexOf("</AdvancedFold>", s.indexOf('data-fine-tune="terrain"')));
  assert.deepEqual(missing(fine, ["setDemSourceEpsg(", "setDemCrop(", "onChange={setTerrainSource}", "setTerrainDetail("]), []);
  assert.deepEqual(missing(s, ["terrainInput.current.click()", "onClick={openSrtmPicker}", "pointsTerrainInput.current.click()", "lidarInput.current.click()", "terrainFromProject"]), []);
});

test("TEM line data: a File card, then the tabs Decays (Map the decay constant gold) and 1D inversion (its run gold); the import note in the message slot", () => {
  const s = read("components/TemPane.jsx");
  assert.match(s, /<CardPane [^\n]*id="tem" label=\{paneName\} one\n\s+message=\{msg \?/);
  for (const k of ['key: "data"', 'key: "decays"', '["invert", tr("1D inversion")]']) assert.ok(s.includes(k), k);
  assert.match(s, /action=\{data && tab === "decays" \? \{ label: tr\("Map the decay constant"\), onClick: mapTau/); // CardPane draws the action gold
  assert.match(read("components/TemInvertPanel.jsx"), /action=\{busy \? null : \{ label: tr\("Invert"\), onClick: run, icon/);
  assert.deepEqual(missing(s, ["open(f)", "timesText: e.target.value", "floor: (v == null", "useStd: e.target.checked", "maxUnc: (v == null", "stdKind: e.target.value", "line: lines.find(",
    "sel: i", "gate: e.target.value", "addGate(st.gate)", "<TemGridTie", "<TemInvertPanel", "<Profiles", "<Decay "]), []);
});

test("FDEM 1D (cards, #5779): the soundings, the errors -> Invert (the gold action), the figures and Add to 3D; the section in the main area", () => {
  const s = read("components/FdemPane.jsx");
  assert.match(s, /<CardPane id="fdem" label=\{tr\("FDEM 1D"\)\}/);
  for (const k of ['key: "data"', 'key: "fit"']) assert.ok(s.includes(k), k);
  assert.match(s, /action=\{data \? \{ label: tr\("Invert"\), onClick: run, disabled: busy/);
  assert.match(s, /result=\{result && ksLine\.length > 0 \? \{ key: result, body:/);
  assert.deepEqual(missing(s, ["openFiles(e.target.files)", "<InResultArea slot={resultSlot} wide view={tr(\"Plots\")} id=\"fdem\" of={result}", "use: e.target.checked", "inphase: e.target.checked", "height: (v == null", "spacing: v", "errRel: (v == null", "errAbs: (v == null",
    "n: (v == null", "first: (v == null", "bottom: (v == null", "lateral: Number(v)", "every: Math.round(v)", "abort.current?.abort()", "setLineKey(", "setSel(", "setAboveDoi(", "addTo3d"]), []);
});

test("MT / AMT (cards, #5779): the files, what to show, the depths in 3D; the pseudosection and the curves in the main area; a viewer, so no gold primary", () => {
  const s = read("components/MtSoundingsPane.jsx");
  assert.match(s, /<CardPane id="mt" label=\{tr\("MT \/ AMT"\)\}\n\s+message=\{msg \?/);
  for (const k of ['key: "line"', '<FoldCard label={tr("Soundings")}', '<InResultArea slot={resultSlot} wide view={tr("Plots")} id="mt" of={stations}']) assert.ok(s.includes(k), k);
  assert.ok(!s.includes("gs-btn--primary"));
  assert.deepEqual(missing(s, ["importEdi(e.target.files)", "setSurveyName(v)", "setLineKey(v)", "onChange={setQuantity}", "onChange={setComp}", "onPick={setStationId}",
    "setStationId(listed[here + d].id)", "<CurvePlot", "Niblett–Bostick transform: a 1D estimate, wrong under a 3D body"]), []);
});

test("GeoTIFF / GXF follows the house rules: Build + what, an index or filter is Compute", () => {
  const s = (read("modules/RasterModule.jsx") + moved("RasterModule"));
  assert.ok(s.includes('{tr("Build the ternary image")}') && s.includes('tr("Compute the filtered grid")') && s.includes('tr("Compute the spectrum")'));
  assert.ok(!s.includes("adds a new raster"));
});

test("Borehole EM: not crowded (97 words, 1.5 screens with the DHEM fixture), so no steps; Add as layers is its one gold primary", () => {
  const s = read("components/BoreholeEmPane.jsx");
  assert.equal((s.match(/gs-btn--primary/g) || []).length, 0); // #5779: CardPane draws the one action, gold, at the panel's foot
  assert.match(s, /action=\{src && !src\.fromProject \? \{ label: tr\("Add as layers"\), onClick: \(\) => addLayers\(src\) \} : null\}/);
});

// #5953 — Matt: the survey panels without the 1-2-3 bar and its Next / Back
test("no Geophysics panel draws a step bar", () => {
  const panels = ["SurveyPane", "SurveyCards", "SurveyPicker", "EmList"].map((n) => `modules/geophysics/${n}.jsx`).concat(["TemPane", "TemInvertPanel", "BoreholeEmPane", "FdemPane", "MtSoundingsPane", "DcipPanel", "InversionPanel", "DownholeLogsPane", "CardPane"].map((n) => `components/${n}.jsx`));
  for (const p of ["modules/GeophysicsModule.jsx", ...panels]) {
    const s = read(p);
    assert.doesNotMatch(s, /<StepPane|<StepBar|<StepDialog|import StepPane/, p); assert.doesNotMatch(s, /tr\("Back"\)/, p);
  }
});
