// TASKS.csv #4171-#4179, #4188, #4189, #4191 (Kendal review, StrixViewer batch 2) — synthetic data only (DH-23-xxx ids, made-up coordinates and grades).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { traceMidPx, collarGapPx, gradeBarMax } from "../src/lib/sectionLabels.js";
import { groundToolPoint, groundCollarsFor, worldPointOnGround } from "../src/modules/viewer/worldPoint.js";
import { syncHoleLabels, LABEL_PAD_M } from "../src/lib/viewer/holeLabels.js";
import { rasterOverlaps } from "../src/lib/rasterOverlap.js";
import { seeThroughPlan, holesUnderTerrain, SEE_THROUGH } from "../src/lib/viewer/seeThrough.js";
import { runDataQC } from "../src/lib/dataQC.js";
import { qcLine } from "../src/lib/startChecklist.js";
import { GRADE } from "../src/modules/viewer/guided/guidedTools.js";
import { customLegendGroups, customColour, FLAG_PRESENT, FLAG_ABSENT } from "../src/lib/customColour.js";
import { keyLayout } from "../src/lib/stripKeyLayout.js";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#4171 the grade bars are capped by the room between the traces, not the collars: two holes from one pad leaving in opposite directions keep long bars", () => {
  // two collars 6 px apart on screen whose traces run 180 px apart; a parallel pair 20 px apart all the way down
  const apart = traceMidPx([[100, 60, 20, -20, -60], [106, 150, 200, 250, 300]]);
  assert.deepEqual(apart, [20, 200]);
  assert.equal(gradeBarMax(collarGapPx([100, 106]), 10, 1), 4, "by the collars: the 4 px floor (the bug)");
  assert.equal(gradeBarMax(collarGapPx(apart), 10, 1), 36, "by the traces: the full length");
  assert.equal(collarGapPx(traceMidPx([[0, 0, 0], [20, 20, 20]])), 20, "close parallel holes keep their gap (#3139)");
  assert.match(src("components/SectionWindow.jsx"), /const barGap = collarGapPx\(traceMidPx\(holes\.map\(\(h\) => \(h\.trace \|\| \[\]\)\.map\(\(p\) => sx\(along\(p\.x, p\.y\)\)\)\)\)\);/);
});

test("#4172 a zoomed section clips everything drawn in data coordinates to the frame; at Fit nothing is clipped", () => {
  const s = src("components/SectionWindow.jsx");
  assert.match(s, /<g data-zoom-clip="" clipPath=\{win\.k > 1 \? `url\(#\$\{plotClipId\}\)` : undefined\}>/);
  const open = s.indexOf('<g data-zoom-clip=""'), close = s.indexOf("</g>{/* #4172 */}");
  assert.ok(open > 0 && close > open);
  const inside = s.slice(open, close);
  for (const part of ["groundPts && groundPts.length > 1" /* TASKS.csv #4612 */, "{points.map((row, i) => {", "{plannedHoles.map((ph, i) => {", "labels.mode !== \"off\"", "<g pointerEvents=\"none\">"]) assert.ok(inside.includes(part), part);
  assert.ok(!inside.includes("Distance along section (m)"), "the axis titles stay outside");
});

test("#4173 with no terrain a ground tool's click over a trace goes on to the ground; the status bar still reads the trace and names the hole", () => {
  const origin = { x: 1000, y: 2000, z: 0 };
  const collars = [{ hole_id: "DH-23-001", x: 1000, y: 2000, z: 100 }, { hole_id: "DH-23-002", x: 1100, y: 2000, z: 100 }, { hole_id: "DH-23-003", x: 1000, y: 2100, z: 100 }];
  const ray = new THREE.Ray(new THREE.Vector3(50, 600, -50), new THREE.Vector3(0, -1, 0)); // straight down at E 1050, N 2050
  const trace = { userData: { holeId: "DH-23-001" }, material: { visible: true }, visible: true, parent: null };
  const hits = [{ object: trace, point: new THREE.Vector3(50, 20, -50), distance: 580 }]; // the trace at RL 20, 80 m under the ground
  const g = groundCollarsFor(null, collars);
  const hover = worldPointOnGround(ray, hits, origin, g);
  assert.equal(hover.z, 20); assert.equal(hover.onHole, "DH-23-001");
  const tool = groundToolPoint(ray, hits, origin, g);
  assert.ok(tool.onCollarSurface && Math.abs(tool.z - 100) < 0.5, JSON.stringify(tool));
  assert.equal(groundToolPoint(ray, hits, origin, null).z, 20, "with a terrain (no collar surface) the hits are as before");
  const v = src("modules/ViewerModule.jsx");
  assert.match(v, /const w = groundPointFromHits\(raycaster, pickHits\(raycaster\)\); \/\/ #3838/);
  assert.match(v, /: groundPointFromHits\(raycaster, pickHits\(raycaster\)\) \/\* #4173 \*\/, raycaster\.ray,/);
  assert.match(src("App.jsx"), /\{cursor\.onHole && <span data-cursor-hole="">\{tr\("on \{hole\}", \{ hole: cursor\.onHole \}\)\}<\/span>\}/);
});

test("#4174 a stretch with no survey station: carried to the section (a pale sleeve, named in the subtitle), the strip log header and the 3D legend", () => {
  assert.match(src("modules/viewer/sectionPayload.js"), /\.\.\.\(t\.assumed\?\.length \? \{ assumed: t\.assumed\.map\(\(sp\) => \(\{ from: sp\.from, to: sp\.to \}\)\) \} : \{\}\)/);
  const s = src("components/SectionWindow.jsx");
  assert.match(s, /const sleeves = \(h\.assumed \|\| \[\]\)\.map\(\(sp\) => \[at\(sp\.from\),/);
  assert.match(s, /data-assumed="" points=/);
  assert.match(s, /if \(holes\.some\(\(h\) => h\.assumed\?\.length\)\) subtitleLines\.push\(\.\.\.wrapText\(tr\("Pale sleeve: no survey station, path assumed\."\)/);
  assert.match(src("components/StripLog.jsx"), /\{assumedSpans\?\.length > 0 && <span data-assumed-note=""[^>]*>\{" · "\}\{tr\("no survey station: \{list\} m, path assumed"/);
  const v = src("modules/ViewerModule.jsx");
  assert.match(v, /assumedSpans=\{tracesRef\.current\?\.find\(\(t\) => t\.hole_id === stripLogHoleId\)\?\.assumed \|\| null\}/);
  assert.match(v, /key: "assumed_path", translated: true, label: tr\("Survey"\), items: \[\[tr\("pale sleeve: path assumed"\), "#c9d3df"\]\]/);
});

test("#4175 collars a few metres apart share one callout naming both; the zoom mark's label sits at the toe", () => {
  const group = new THREE.Group();
  const made = [];
  const makeSprite = (t) => { const s = new THREE.Sprite(); s.userData.text = t; made.push(t); return s; };
  makeSprite.callout = (items) => { const s = new THREE.Sprite(); s.userData.items = items; return s; };
  const anchors = [{ id: "DH-23-003", x: 0, y: 0, z: 0, zWorld: 500, depth: 450 }, { id: "DH-23-004", x: 7, y: 0, z: 0, zWorld: 500, depth: 395 }, { id: "DH-23-009", x: 300, y: 0, z: 0, zWorld: 500, depth: 200 }];
  syncHoleLabels(group, anchors, "hole_id", makeSprite);
  assert.equal(LABEL_PAD_M, 10);
  assert.equal(group.children.length, 2, "one callout for the two close collars, one label for the far hole");
  assert.equal(group.children[0].userData.tip, "DH-23-003\nDH-23-004");
  assert.match(src("modules/viewer/zoomMark.js"), /const at = pts\[pts\.length - 1\];[^\n]*\n  sp\.position\.set\(at\.x, at\.y \+ 6, at\.z\);/);
});

test("#4176 rasters flat only for want of a terrain are draped when it arrives (overlapping ones, in the same update); a user's choice is kept", () => {
  assert.equal(rasterOverlaps([0, 0, 10, 10], [5, 5, 20, 20]), true);
  assert.equal(rasterOverlaps([0, 0, 10, 10], [11, 0, 20, 10]), false);
  assert.equal(rasterOverlaps(null, [0, 0, 1, 1]), false);
  const st = src("lib/store.jsx");
  assert.match(st, /\.\.\.\(!terrainRef\.current && raster\?\.drapeMode == null \? \{ drapeAuto: true \} : \{\}\)/);
  assert.match(st, /if \("drapeMode" in patch \|\| "elevation" in patch\) delete n\.drapeAuto;/);
  assert.match(st, /return \{ \.\.\.rest, drapeMode: "terrain", drapedWith: id \};/);
  assert.match(src("modules/ViewerModule.jsx"), /notice\("Draped \{n\} image\(s\) on the terrain: \{names\}\."/);
});

test("#4177 holes under an opaque terrain: drawn half see-through once; Identify and Data QC say which collars sit above or below it", () => {
  const terrain = { id: "t1", bbox: [0, 0, 100, 100], gridW: 2, gridH: 2, elevations: [100, 100, 100, 100], opacity: 1 };
  const traces = [{ hole_id: "DH-23-001", wx: [50, 50, 50], wy: [50, 50, 50], wz: [100, 60, 20] }];
  assert.equal(holesUnderTerrain(traces, terrain), 1);
  const plan = seeThroughPlan(terrain, [{ id: "r1", drapeMode: "terrain", opacity: 0.85 }, { id: "r2", drapeMode: "terrain", opacity: 0.4 }, { id: "r3", drapeMode: "flat" }], traces);
  assert.deepEqual(plan, { terrain: { opacity: SEE_THROUGH, seeThrough: true }, rasters: ["r1"] });
  assert.equal(seeThroughPlan({ ...terrain, seeThrough: true }, [], traces), null, "once per terrain");
  assert.equal(seeThroughPlan({ ...terrain, opacity: 0.7 }, [], traces), null, "a user's opacity is kept");
  const collars = [{ hole_id: "DH-23-001", x: 10, y: 10, z: 96 }, { hole_id: "DH-23-002", x: 20, y: 20, z: 108 }, { hole_id: "DH-23-003", x: 30, y: 30, z: 100.2 }];
  const qc = runDataQC({ project: {}, collars, survey: [], layers: {}, boundaries: [], assays: [], terrain }).issues.find((i) => /compared with the terrain/.test(i.message));
  assert.match(qc.message, /Below: DH-23-001 \(4\.0 m\)\. Above: DH-23-002 \(8\.0 m\)\.$/);
  assert.match(src("lib/viewer/identify.js"), /tr\(dz > 0 \? "\{g\} m, collar \{d\} m above" : "\{g\} m, collar \{d\} m below"/);
});

test("#4178 the start card's check line no longer points at a ribbon Basic tools hides; its Open button opens Data QC", () => {
  assert.equal(qcLine({ error: 0, warning: 2 }), "Check my data: 2 things to look at.");
  assert.match(src("components/StartDialogs.jsx"), /requestModuleAction\("open-data-qc"\)/);
  assert.match(src("modules/ViewerModule.jsx"), /useModuleAction\(\["open-data-qc"\], \(\) => setQcModalOpen\(true\)\);/);
});

test("#4179 the Grade model proposes the element on screen, else the project's lead metal by its assays (any deposit type), else the most results above detection", () => {
  const els = [{ symbol: "Au", unit: "ppm" }, { symbol: "Cu", unit: "ppm" }, { symbol: "Zn", unit: "ppm" }];
  // a copper project: Au at half its limit everywhere, Cu over 1000 ppm on a third of the samples
  const assays = Array.from({ length: 30 }, (_, i) => ({ hole_id: "DH-23-001", from: i, to: i + 1, values: { Au: 0.0025, Cu: i < 10 ? 2500 : 300, Zn: 40 + i }, bdl: ["Au"] }));
  assert.equal(GRADE.suggest({ assayElements: els, assays, shownElements: ["Zn"] }).value, "Zn");
  const lead = GRADE.suggest({ assayElements: els, assays, shownElements: [] });
  assert.equal(lead.value, "Cu"); assert.match(lead.reason, /lead metal/);
  // nothing reaches a mineralized level: the most results above detection, and no count claimed on a tie
  const low = Array.from({ length: 30 }, (_, i) => ({ hole_id: "DH-23-002", from: i, to: i + 1, values: { Au: 0.01, Cu: 30, Zn: 40 } }));
  const tie = GRADE.suggest({ assayElements: els, assays: low, shownElements: [] });
  assert.equal(tie.reason, null);
});

test("#4188 a 0 / 1 flag column is two classes, present / absent; the field comes first in the legend title", () => {
  const L = { id: "swir", name: "Spectral log (copy: ids renumbered)", rows: [{ hole_id: "DH-23-001", depth: 10, value: 1, Epidote: 0 }, { hole_id: "DH-23-001", depth: 20, value: 0, Epidote: 1 }, { hole_id: "DH-23-001", depth: 30, value: 1, Epidote: 1 }] };
  const g = customLegendGroups([L], {}, {});
  assert.deepEqual(g[0].items, [["present (1)", FLAG_PRESENT], ["absent (0)", FLAG_ABSENT]]);
  assert.equal(customColour(L, {}, L.rows[0]), FLAG_PRESENT); assert.equal(customColour(L, {}, L.rows[1]), FLAG_ABSENT);
  assert.equal(customLegendGroups([L], {}, { "custom:swir": { colourBy: "Epidote" } })[0].label, "Epidote · Spectral log (copy: ids renumbered)");
  assert.match(src("lib/viewer/identify.js"), /const cut = tipLines\[1\]\?\.lastIndexOf\(": "\) >= 0/);
});

test("#4189 the strip log's class key wraps at the figure's width", () => {
  const texts = ["≤ 50", "50–120", "120–400", "> 400"];
  const wide = keyLayout(texts, 100, 1000);
  assert.equal(wide.rows, 1);
  const narrow = keyLayout(texts, 100, 270, 40);
  assert.ok(narrow.rows > 1, JSON.stringify(narrow));
  for (const p of narrow.places) assert.ok(p.x < 270, JSON.stringify(p));
  assert.equal(narrow.places.find((p) => p.row === 1).x, 40, "a new row starts at x1");
});

test("#4191 the one-line slips: the buffer cap, the Style dialog's select, the legend's unit, Best intercepts' words, the side-by-side logs", () => {
  assert.match(src("modules/viewer/ViewerParts.jsx"), /\{spacing\.buffer < spacing\.spacing \/ 2 - 0\.5 \? tr\("the cap"\)/);
  assert.match(src("components/LayerStyleModal.jsx"), /flex: 1, minWidth: 0, width: 0 \/\* #4191 \(3\)/);
  assert.match(src("modules/ViewerModule.jsx"), /project\?\.displayUnits \/\* #4191 \(4\)/);
  const bi = src("components/BestIntercepts.jsx");
  assert.match(bi, /concentrated > 0 && !perHole/);
  assert.match(bi, /tr\("No sample reaches the cut-off: the highest is \{top\} \{unit\}\."/);
  const ms = src("components/MultiStripLogModal.jsx");
  assert.match(ms, /max: Math\.min\(MULTI_MAX_HOLES, withData\.length\)/);
  assert.match(ms, /picked\.length \? tr\("Choose an element or a log\."\)/);
});
