// TASKS.csv #4304 (sheet-fitting R6) — a Layout viewport records the rasters its picture drew, and 'Load from view' keys those rasters. Synthetic rasters only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shownRasterIds, rastersOfView } from "../src/lib/shownRasters.js";
import { rasterLegendGroups } from "../src/lib/legendGroups.js";

const grid = (id, visible) => ({ id, name: `${id}.grd`, grid: true, visible, surveyMethod: "mag", units: "nT", colourStops: [[0, "#000000"], [1, "#ffffff"]], colourRange: [100, 200] });
const tmi = grid("tmi", true), k = grid("k", false), dem = { id: "dem", name: "Picture", dataUrl: "data:image/png;base64,AA", visible: true };

test("the capture records the rasters the view draws: every one not hidden", () => {
  assert.deepEqual(shownRasterIds([tmi, k, dem, { id: null }]), ["tmi", "dem"]);
  assert.deepEqual(shownRasterIds(null), []);
});

test("Load from view keys the rasters the viewport drew, not those shown now; an old viewport keeps today's rule", () => {
  const now = [{ ...tmi, visible: false }, { ...k, visible: true }]; // since the capture, TMI was hidden and K shown
  const keys = (list) => rasterLegendGroups(list).map((g) => g.key);
  assert.deepEqual(keys(rastersOfView(now, ["tmi"])), ["raster_tmi"]); // the picture shows TMI: its colour bar, though hidden now
  assert.deepEqual(keys(rastersOfView(now, undefined)), ["raster_k"]); // recorded nothing (captured before #4304): the rasters shown now
  assert.deepEqual(keys(rastersOfView(now, [])), []); // drew none: none
  assert.deepEqual(rastersOfView(now, ["tmi", "gone"]).map((r) => r.id), ["tmi"]); // one deleted since: left out
  const g = rasterLegendGroups(rastersOfView(now, ["tmi"]))[0];
  assert.ok(g.ramp, "a colour bar (the #4280 item)");
});

test("wiring: captured in the 3D view, kept by the store on a new or refreshed viewport, read by Load from view, left out of a template", () => {
  const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(src("modules/ViewerModule.jsx"), /shownRasters: shownRasterIds\(rastersNowRef\.current\)/);
  assert.match(src("modules/ViewerModule.jsx"), /const rastersNowRef = useRef\(rasters\); rastersNowRef\.current = rasters;/);
  const st = src("lib/store.jsx");
  assert.match(st, /\.\.\.\(Array\.isArray\(res\.shownRasters\) \? \{ shownRasters: res\.shownRasters \} : \{\}\)/);
  assert.match(st, /shownRasters: Array\.isArray\(res\.shownRasters\) \? res\.shownRasters : undefined/);
  const lm = src("modules/LayoutModule.jsx");
  assert.match(lm, /const viewRasters = rastersOfView\(rasters, shown\);/);
  assert.match(lm, /rasterLegendGroups\(viewRasters\.filter\(\(r\) => !isScoreRaster\(r\)\)/);
  assert.match(lm, /scoreRasterLegendGroups\(viewRasters\)/);
  assert.match(lm, /shown: vp\.shownRasters \/\* #4304 \*\//);
  assert.match(lm, /map layer, raster or boundary\./);
  assert.match(src("lib/layoutTitleBlock.js"), /"capturedFixedScale", "capturedTrueScale", "shownRasters"/);
});
