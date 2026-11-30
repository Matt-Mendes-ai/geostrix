// TASKS.csv #4210 (Kendal review) — the only alteration data was a point log (SWIR minerals as 0 / 1 flags at one depth per sample, a custom layer), and the Alteration
// halo read interval logs only: its pane opened on an empty 'Choose a code…' with no word, the guided card said 'an Alteration log is needed'. A point log's numeric
// field is now a halo source (a reading at or above a value is altered), the pane says why it is empty, and the card names the point log. Synthetic data.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pointFlagLayers, pointFlagCounts, pointFlagIntervals } from "../src/lib/pointFlagHalo.js";
import { ALTERATION } from "../src/modules/viewer/guided/guidedTools.js";
import { guidedCtx } from "../src/modules/viewer/guided/guidedRun.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// three holes, a reading every 10 m from 5 to 95 m; Epidote 1 below 50 m, White Mica 1 above; one hole has a 60 m gap with no reading
const swir = [];
for (const h of ["DH-23-001", "DH-23-002", "DH-23-003"]) for (let d = 5; d < 100; d += 10) if (!(h === "DH-23-003" && d > 20 && d < 80)) swir.push({ hole_id: h, depth: d, value: "S" + d, Epidote: d > 50 ? 1 : 0, "White Mica": d > 50 ? "0" : "1", note: "x" });
const intervalLayer = { id: 2, name: "Litho codes", rows: [{ hole_id: "DH-23-001", from: 0, to: 5, value: "A", n: 1 }, { hole_id: "DH-23-001", from: 5, to: 9, value: "B", n: 2 }, { hole_id: "DH-23-002", from: 0, to: 3, value: "A", n: 3 }] };

test("#4210 a point log with numeric fields is offered; an interval layer is not", () => {
  assert.deepEqual(pointFlagLayers([{ id: 1, name: "SWIR", rows: swir }, intervalLayer]), [{ id: 1, name: "SWIR", fields: ["Epidote", "White Mica"] }]);
  assert.deepEqual([...pointFlagCounts(swir, ["Epidote", "White Mica"], 1)], [["Epidote", 12], ["White Mica", 12]] /* 5 + 5 + 2 each */);
  assert.deepEqual([...pointFlagCounts(swir, ["Epidote"], 2)], [["Epidote", 0]]);
});

test("#4210 each reading stands for the core half-way to its neighbours, no more than half the median step; a long gap stays unknown", () => {
  const iv = pointFlagIntervals(swir, "Epidote", 1);
  const one = iv.filter((r) => r.hole_id === "DH-23-001");
  assert.equal(one.length, 10);
  assert.deepEqual(one.slice(0, 2), [{ hole_id: "DH-23-001", from: 0, to: 10, value: "Epidote < 1" }, { hole_id: "DH-23-001", from: 10, to: 20, value: "Epidote < 1" }]);
  assert.deepEqual(one.at(-1), { hole_id: "DH-23-001", from: 90, to: 100, value: "Epidote" });
  // DH-23-003: readings at 5, 15, 85, 95: the 15 m reading reaches 5 m down only, the 85 m one 5 m up only; 20-80 m is in no interval
  const three = iv.filter((r) => r.hole_id === "DH-23-003");
  assert.deepEqual(three.map((r) => [r.from, r.to]), [[0, 10], [10, 20], [80, 90], [90, 100]]);
  // a blank or non-numeric reading is left out, not unaltered
  assert.equal(pointFlagIntervals([{ hole_id: "H", depth: 1, F: "" }, { hole_id: "H", depth: 2, F: 1 }, { hole_id: "H", depth: 3, F: "n/a" }], "F", 1).length, 1);
  // "0" / "1" strings read as numbers
  assert.equal(pointFlagIntervals(swir, "White Mica", 1).filter((r) => r.value === "White Mica").length, 12);
});

test("#4210 the guided card names the point log instead of asking for an Alteration log", () => {
  const ctx = guidedCtx({ layers: {}, customLayers: [{ id: 1, name: "SWIR", rows: swir }] }, () => []);
  assert.equal(ALTERATION.feed(ctx), "No alteration logged as intervals. SWIR holds point readings: build their halo in 3D Modelling > Alteration, Layer: SWIR.");
  assert.equal(ALTERATION.feed(guidedCtx({ layers: {} }, () => [])), "No alteration logged: an Alteration log is needed.");
  assert.match(read("../src/modules/viewer/guided/GuidedTool.jsx"), /custom: store\.customLayers \|\| \[\] \/\* #4210 \*\//, "the card's ctx and the AI's carry the same fields");
});

test("#4210 the pane offers the point log, its threshold and codes, says why it is empty; the run reads 'points:<id>'", () => {
  const pane = read("../src/modules/viewer/panes/AlterationPane.jsx");
  assert.ok(pane.includes('{altPointLayers.map((c) => <option key={`p${c.id}`} value={`points:${c.id}`}>{tr("{name} (point readings)", { name: c.name })}</option>)}'));
  assert.ok(pane.includes('<NumberInput aria-label={tr("Altered at or above")} value={altPoint.min}'));
  assert.ok(pane.includes('{tr("{code} ({n} readings at or above {min})", { code: u, n: altLoggedM.get(u) || 0, min: altPoint.min })}'));
  assert.ok(pane.includes('{!altSourceCodes.length && !altPointLayers.length && <div'));
  assert.ok(pane.includes("altPoint ? { layer: altSource.layer, min: altPoint.min } /* #4210 */ :"));
  const panes = read("../src/modules/viewer/ModellingPanes.jsx");
  assert.ok(panes.includes("const altPointLayers = useMemo(() => (toolPane === \"alteration\" ? pointFlagLayers(customLayersAll) : []), [toolPane, customLayersAll]);"));
  assert.ok(panes.includes("if (altPoint) return altPoint.fields;"));
  const run = read("../src/modules/viewer/modellingRuns.js");
  assert.ok(run.includes('const pointSrc = !isCode && source?.layer?.startsWith("points:")'));
  assert.ok(run.includes('(pointSrc ? (await import("../../lib/pointFlagHalo.js")).pointFlagIntervals(srcRows, altValue, pointMin) /* #4210 */ : customSrc ? srcRows : layers[sourceKey])'));
  assert.ok(run.includes("...(pointSrc ? { pointReadings: { field: altValue, alteredAtLeast: pointMin } } : {}), // #4210"));
});
