// TASKS.csv #4290 (Kendal review) — small slips met in Maps: the items fixed here (1, 2, 3, 5, 6, 10, 11, 13, 14, 15, 16). Synthetic values.
import { moved } from "./helpers/panelSource.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { guessRasterMethod } from "../src/lib/rasterMethod.js";
import { rankCrs } from "../src/lib/crsSearch.js";
import { collarColouring } from "../src/lib/collarMapStyle.js";
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#4290 (11) RTP, AS, 1VD and K grids are offered their kind from the name", () => {
  assert.equal(guessRasterMethod({ name: "SYN_RTP_25m.grd" }), "mag_rtp");
  assert.equal(guessRasterMethod({ name: "SYN_AS_25m.grd" }), "mag_as");
  assert.equal(guessRasterMethod({ name: "SYN_1VD_25m.grd" }), "mag_1vd");
  assert.equal(guessRasterMethod({ name: "SYN_K_25m.grd" }), "rad_k");
  assert.equal(guessRasterMethod({ name: "SYN_TMI_25m.grd" }), "mag");
  assert.equal(guessRasterMethod({ name: "SYN_eTh_25m.grd" }), "rad_th");
});

test("#4290 (14) a CRS search with the spaces left out", () => {
  const list = [{ code: 22709, name: "NAD83(CSRS)v7 / UTM zone 9N" }, { code: 32609, name: "WGS 84 / UTM zone 9N" }];
  assert.deepEqual(rankCrs(list, "csrsv7 9n").map((c) => c.code), [22709]);
  assert.deepEqual(rankCrs(list, "CSRS v7").map((c) => c.code), [22709]);
});

test("#4290 (3, 5) the legend: a class of one value reads as that value; classes after the first start '>'", () => {
  const v = [...Array(10).fill(0.00111), 0.002, 0.004, 0.006, 0.008, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06];
  const c = collarColouring(v.map((_, i) => ({ hole_id: i })), { values: new Map(v.map((x, i) => [i, x])) });
  assert.equal(c.legend[0].label, "0.00111 (10)");
  assert.ok(c.legend.slice(1).every((l) => l.label.startsWith("> ")));
});

test("#4290 the plan, the panes and the boxes", () => {
  const p = src("components/MapsPlanView.jsx");
  assert.ok(p.includes("const readoutNumber = (v) =>"), "(1) every whole digit and one more");
  assert.ok(p.includes("terrainGroundAt(terrain, wp.x, wp.y)"), "(2) the ground under the cursor");
  assert.ok(p.includes("let p = p0, best = 8 * v.mPerPx;"), "(13) Measure takes a collar within 8 px");
  assert.ok(p.includes("gradeUnitLabel(e.symbol, e.unit)"), "(3) the sample legend's unit");
  assert.ok(src("components/HoleValueGridPanel.jsx").includes('tr("{n} of {total} holes share one collar point."'), "(6)");
  assert.equal(((src("modules/GeophysicsModule.jsx") + moved("GeophysicsModule")).match(/Math\.round\(b\.elevation \* 10\) \/ 10/g) || []).length, 1, "(10) 558.5 shows 558.5");
  assert.equal((moved("GeophysicsModule").match(/<OnGround /g) || []).length, 2, "(10) in both cards: boundaries and claims (#5948)");
  assert.match(moved("RasterModule"), /<label className="mp-opacity"><span>\{tr\("Opacity"\)\}<\/span><span className="tl-slider"/, "(15): the slider takes what the word leaves (#5948)");
  assert.ok(src("components/MineGridPanel.jsx").includes("<PictureChoice label={tr(\"Tie from\")}"), "(16): pictures in a grid, not a list that ran past the pane (#5779)");
});
