// TASKS.csv #4070 — Modelling codes, Model settings, geoML models and Model from map as steps (Matt's layout C): each is a StepPane, and every
// setting and tool it had before is still in it (a step, Fine-tune, or the top), so nothing was lost in the move. Pure: reads the source.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const missing = (src, list) => list.filter((k) => !src.includes(k));

test("Modelling codes in one column (#5779): the list, then Pick, Box, Number and Body; everything it had before is in it", () => {
  const s = read("components/ModellingCodesPane.jsx");
  assert.match(s, /<StepPane id="mcodes" label=\{tr\("Modelling codes"\)\} column/);
  for (const k of ['id: "pick"', 'id: "box"', 'id: "number"', 'id: "body"', 'data-fine-tune="mcodes"', "onClick: () => onBuildBody(bodyCode)"]) assert.ok(s.includes(k), k);
  assert.deepEqual(missing(s, ["setPickMode(start", "setBoxOn(start", "onChange={setFillBetween}", "chooseBoxCode(", "uncodeBoxRows()", "codeBoxRows(boxConflict.code, true)", "assignSelected(", "setConnectFrom(",
    "onChange={setBodyCode}", "iso: Number(v)", "search: n ?? 0", "cell: n ?? 0", "largest: on", "unloggedOutside: on", "assaySymbol: v", "assayCutoff:", "reachLimit: on",
    "applyHolesOrder", "deleteCodesNamed(", "leaveOut(", "setPickedCodes(", "setCode(c.name, { color:", "setCode(c.name, { role:", "showCode(c.name)", "moveCode(c.name, -1)", "moveCode(c.name, 1)",
    "setNumberCodes(", "autoNumber(", "mode: v", 'type("dip")', 'type("dipDir")', 'type("gap")', "computeSheets()", "setSheetPreview(", "assign: {}, ties: []"]), []);
});

test("Model settings in one column (#5779): which holes, how fine, the trends; the rest in Fine-tune; the Guide's door opens its step", () => {
  const s = read("modules/viewer/panes/SettingsPane.jsx");
  assert.match(s, /<StepPane id="settings" label=\{tr\("Model settings"\)\} column/);
  for (const k of ['key: "area"', 'key: "detail"', 'key: "trend"']) assert.ok(s.includes(k), k);
  assert.match(s, /hasTrends \? tr\("Trends"\) : tr\("Trend"\)/); // the name the run messages give
  assert.deepEqual(missing(s, ["setModelArea(", "setModelDomainId(", "<ModelAreaRange", "clusterNote(", "setUnitField(", "setActiveInterceptSetId(", "onChange={setClipToDomainBoundary}", "onChange={setClipToTopo}",
    "onChange={setLimitToContacts}", "setContactReachM(", "setOrientTypesSel(", "setModelResolution(", "onChange={setSurfaceDetail}", "setRangeMultiplier(", "setThinPicks(", "setThinWindowM(", "setOrientationReachM(",
    "setSmoothClusters", "enabled: v", 'ell("azimuth"', 'ell("dip"', 'ell("major"', 'ell("semiMajor"', 'ell("minor"', 'ell("minSamples"', "<TrendHelper", "<TrendsPanel"]), []);
  const mp = read("modules/viewer/ModellingPanes.jsx");
  assert.match(mp, /requestStep\("settings", s\.resolution && !s\.area && !s\.holes \? "detail" : "area"\)/);
});

test("geoML models, one column (#5779): the model, its codes or element, how it is drawn; the run's limits, size and time over the gold button, this session under it", () => {
  const s = read("components/PredictivePanel.jsx");
  assert.match(s, /<StepPane id="geoml" label=\{tr\("geoML models"\)\} column/);
  for (const k of ['key: "kind"', 'key: "what"', 'key: "shape"']) assert.ok(s.includes(k), k);
  assert.match(s, /action=\{kind === "rock" \? \{ icon: <Sparkles size=\{15\} \/>, label: /);
  const over = s.slice(s.indexOf("</AdvancedFold>", s.indexOf('id="geoml"'))); // not in the closed Fine-tune
  for (const k of ["unitPlan.focused", "unitPlan.factor > 1", "unitPlan.capped", "gradePlan.factor > 1", "<BlockWarnings plan={unitBlocks} />", "<BlockWarnings plan={gradeBlocks} />", 'data-geoml-job=""', "cancelRun("]) assert.ok(over.includes(k), k);
  assert.ok(s.includes("onClick: runUnit, disabled: !ready || !unit.size || rockEmpty }"));
  assert.ok(s.includes("onClick: runGrade, disabled: !ready || !element || gradeEmpty }"));
  assert.match(s, /result=\{\{ key: runs\.length \? runs\.length : null/);
  assert.deepEqual(missing(s, ["setKind", "setQuality(", "setUnit(", "setLeaveOut(", "setUnitName(", "onChange={setDeep}", "onChange={setUseHidden}", "onChange={setDenseNear}", "onChange={setHeldOut}", "setShapePick(", "setBodyPct(",
    "blockSizes.setUnit", "setElement(", "onChange={setShellsOn}", "setCutoffText(", "onChange={setBandsOn}", "blockSizes.setGrade", "cancelRun(", "cancelJob(busyJob)", "addonUninstall()", "<GeomlAddonCard", "<GeomlRuns", 'tr("Not a resource estimate.")']), []);
  assert.deepEqual(missing(read("modules/viewer/PredictiveRuns.jsx") + read("modules/viewer/PredictiveAddonCard.jsx"), ["<GeomlRunAdvice", "<GeomlMissedIntercepts", "Update to {v}…", "Install geoML…", "addonInstall()", "addonCancelInstall()", "Not now"]), []); // #5949
});

test("Model from map in one column (#5779): map, order, data -> Build (still data-mcp=map-run for the AI app), then the fit card", () => {
  const s = read("components/MapModelPanel.jsx");
  assert.match(s, /<StepPane id="mapmodel" label=\{tr\("Model from map"\)\} column fold=/);
  for (const k of ['key: "map"', 'key: "order"', 'key: "data"']) assert.ok(s.includes(k), k);
  assert.match(s, /attrs: \{ "data-mcp": "map-run" \}/);
  assert.match(s, /result=\{\{ key: fit && !busy \? fit : null, title: tr\("Match to the map"\), body: fit && !busy \? <MapFitCard/);
  assert.match(s, /<div ref=\{roleListRef\} /, "the cut offer's 'change the roles' still scrolls to the order");
  assert.deepEqual(missing(s, ["setLayerId(", "setField(", "setDescField(", "setClasses(", "setFaultLayerId(", "setFault(f.i, { on:", "setFault(f.i, { dip:", "setFault(f.i, { dipDir:", "<FaultPickOffer",
    "undoFaults", "<CutOffer", "setCut(null)", "setOrderFrom(", "move(i, d)", "step(-1, first", "step(1, last", "setRole(u,", "setBreaks(", "setShowWhy(", "setRelation(", "setUseHoles(", "setCodeEdit(", "onChange={setFullDetail}",
    "setBodyOff(", "setBodyDepth(", "setBodyShape(", "setSheetDip(", "setSheetDipDir(", "fitToLogs", "setBodyDip(", "setBodyFlare(", "onBuildBodies?.("]), []);
});

test("side 5's buttons carry a role (#4069): none left without one in these files", async () => {
  const { buttonTags, hasRole } = await import("../scripts/button-roles.mjs");
  for (const f of ["components/MapModelPanel.jsx", "components/PredictivePanel.jsx", "components/CorrelationMatrix.jsx", "components/GeomlResultBlock.jsx", "components/LithoSuggestBox.jsx", "components/DomainsPanel.jsx",
    "components/GeomlMissedIntercepts.jsx", "components/DomainCaps.jsx", "components/AlterationBoxModal.jsx", "components/GeomlBlockSize.jsx", "components/ModellingCodesPane.jsx"]) {
    const left = buttonTags(read(f)).filter((t) => !hasRole(t.text)).length;
    assert.equal(left, 0, f);
  }
});
