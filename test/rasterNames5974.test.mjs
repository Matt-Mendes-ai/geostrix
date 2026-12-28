// TASKS.csv #5974 — two rasters of one name could not be told apart in the lists, a legend or an export, and what finds a raster by its name found the first. The store now
// gives the second a number, whichever tool adds it. Names already in a project stay. The real store; made-up rasters.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import { uniqueName, isNamed } from "../src/lib/uniqueName.js";
import { madeByIdw } from "../src/lib/eulerPlace.js";

const B = await buildStore();
const r = (name, more = {}) => ({ name, bbox: [0, 0, 1, 1], dataUrl: "", ...more });
const names = (v) => v.s.rasters.map((x) => x.name);

test("the second and the third of a name, also when added together; the ids still go to the right one", async () => {
  const v = await mount(B);
  const ids = [v.s.addRaster(r("Hillshade")), v.s.addRaster(r("Hillshade")), v.s.addRaster(r("Slope")), v.s.addRaster(r("Hillshade"))];
  await until(() => v.s.rasters.length === 4, "the rasters");
  assert.deepEqual(names(v), ["Hillshade", "Hillshade (2)", "Slope", "Hillshade (3)"]); assert.deepEqual(v.s.rasters.map((x) => x.id), ids);
  v.s.removeRaster(ids[1]); await wait(); v.s.addRaster(r("Hillshade")); await wait();
  assert.deepEqual(names(v), ["Hillshade", "Slope", "Hillshade (3)", "Hillshade (2)"], "a freed number is used again");
  assert.equal(v.s.freeRasterName("Slope"), "Slope (2)"); assert.equal(v.s.freeRasterName("New"), "New");
  v.s.addRaster(r(undefined)); v.s.addRaster(r(undefined)); await wait(); assert.deepEqual(names(v).slice(4), [undefined, undefined], "no name: none is made up");
});

test("a tool that replaces its own raster keeps its name, also when another raster has taken it", async () => {
  const v = await mount(B), own = { provenance: { tool: "T" } };
  const again = () => { v.s.rasters.filter((x) => isNamed(x.name, "Predicted") && x.provenance?.tool === "T").forEach((x) => v.s.removeRaster(x.id)); v.s.addRaster(r("Predicted", own)); };
  again(); await wait(); again(); await wait(); assert.deepEqual(names(v), ["Predicted"]);
  v.s.removeRaster(v.s.rasters[0].id); v.s.addRaster(r("Predicted")); await wait(); // an imported picture of that name
  again(); await wait(); again(); await wait(); again(); await wait(); assert.deepEqual(names(v), ["Predicted", "Predicted (2)"]);
  assert.ok(!isNamed("Predicted (a over b)", "Predicted") && !isNamed("Predicted 2", "Predicted"));
  const src = fs.readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(src, /isNamed\(r\.name, mapName\) && r\.provenance\?\.tool === PREDICTED_TOOL/); assert.match(src, /isNamed\(r\.name, dName\) && r\.provenance\?\.tool === DIFFER_TOOL/);
});

test("a project with two of a name opens as it was saved, twice; undo leaves them; another tab has its own names", async () => {
  const v = await mount(B);
  v.s.addRaster(r("Mag")); v.s.addRaster(r("Mag")); await until(() => v.s.rasters.length === 2, "the rasters");
  let text = null; globalThis.desktop.saveFile = async (o) => { text = o.content ?? o.contents ?? o.data ?? o; return { ok: true, filePath: "C:/x/a.geostrix.json" }; };
  assert.ok((await v.s.saveProject()).ok);
  const old = text.replaceAll("Mag (2)", "Mag"); // as an older GeoStrix saved it
  const a = v.tab(); await v.newTab(); v.s.addRaster(r("Mag")); await wait(); assert.deepEqual(names(v), ["Mag"], "the other project's names do not count");
  await v.show(a); assert.deepEqual(names(v), ["Mag", "Mag (2)"]);
  for (const [content, want, file] of [[text, ["Mag", "Mag (2)"], "b"], [old, ["Mag", "Mag"], "c"]]) { await v.newTab(); await v.s.openProject({ ok: true, content, filePath: `C:/x/${file}.geostrix.json` }); await until(() => v.s.rasters.length === 2, "the project"); assert.deepEqual(names(v), want); }
  v.s.addRaster(r("Mag")); await wait(); assert.deepEqual(names(v), ["Mag", "Mag", "Mag (2)"]);
  v.s.setProjectName("Renamed"); await wait(900); v.s.undo?.(); await wait(); v.s.redo?.(); await wait(); assert.deepEqual(names(v), ["Mag", "Mag", "Mag (2)"]);
});

test("a write that lands after its project left the screen is numbered among that project's rasters", async () => {
  const v = await mount(B); v.s.addRaster(r("Grid")); await wait(); const a = v.tab(), late = v.s.addRaster;
  await v.newTab(); v.s.addRaster(r("Other")); await wait(); late(r("Grid")); await wait(200);
  assert.deepEqual(names(v), ["Other"]); await v.show(a); assert.deepEqual(names(v), ["Grid", "Grid (2)"]);
});

test("what follows a filter to its source by name follows the one it was made from", () => {
  const a = { name: "Mag", provenance: { tool: "Import" } }, idw = { name: "Mag (2)", provenance: { tool: "IDW gridding" } }, f = { name: "Mag (2) — RTP", filter: { sourceRaster: "Mag (2)" } };
  assert.equal(madeByIdw(f, [a, idw, f]), true); assert.equal(uniqueName("Mag", ["Mag", "Mag (2)"]), "Mag (3)");
});

test("Maps says the name it was given", () => {
  const src = fs.readFileSync(new URL("../src/modules/RasterModule.jsx", import.meta.url), "utf8");
  assert.equal(src.match(/nr\.name = freeRasterName\(nr\.name\)/g)?.length, 5, "worms, tilt-depth, a filter, the matched filter, a crop");
});
