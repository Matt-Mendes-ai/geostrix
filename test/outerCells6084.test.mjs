// TASKS.csv #6084 — what the cells around an inversion's model add to its fit: the line on the card, provenance.txt and the file of one number per station. Made-up figures.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { f32ToB64 } from "../src/lib/base64.js";
import { outerPart, outerFigure } from "../src/lib/outerCells.js";
import { buildModelExportZip, decodeStationData } from "../src/lib/modelExport.js";
import { readZipEntries } from "../src/lib/shapefile.js";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
const outer = [30, 40, 50, 60], observed = [12, 22, 28, 41], predicted = [10, 20, 30, 40], std = [2, 2, 2, 2];
const cells = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 2; k++) cells.push({ x: 500010 + 20 * i, y: 6200010 + 20 * j, z: 910 + 20 * k, dx: 20, dy: 20, dz: 20, value: 0.01, support: 1 });
const model = (more = {}, method = "mag") => ({ id: "m", name: "Made up", source: "simpeg", method, property: method === "mag" ? "susceptibility (SI)" : "density contrast (g/cc)", cells,
  params: { mesh: { outerCells: 120 }, inducingField: { strengthNT: 55000, inclination: 74, declinationGrid: 18 } },
  stationData: { base: [500000, 6200000], x: f32ToB64([10, 30, 50, 30]), y: f32ToB64([10, 10, 30, 50]), z: f32ToB64([955, 955, 955, 955]), observed: f32ToB64(observed), predicted: f32ToB64(predicted), std: f32ToB64(std), ...more } });
const unzip = async (m) => { const r = await buildModelExportZip(m, 32609), e = await readZipEntries(r.zip, /./); return (end) => { const k = r.files.find((f) => f.endsWith(end)); return k && new TextDecoder().decode(e.get ? e.get(k) : e[k]); }; };

test("the mean is of the sizes: a rise and a fall do not cancel", () => {
  assert.deepEqual(outerPart([3, -3]), { mean: 3, min: -3, max: 3, varies: 3 });
  assert.equal(outerPart(outer).mean, 45);
  assert.equal(outerPart(null), null);
  assert.equal(outerPart([]), null);
});
test("two figures, more before the point", () => {
  assert.deepEqual([43.2, 143.6, 3.04, 0.412, 0].map(outerFigure), ["43", "144", "3", "0.41", "0"]);
});
test("the export: one number per station and what it does to the fit", async () => {
  const text = await unzip(model({ outer: f32ToB64(outer) }));
  const obs = text("_outer_cells.obs"), rows = obs.trim().split(/\r?\n/).filter((l) => l.trim().split(/\s+/).length === 5);
  assert.deepEqual(rows.map((l) => +l.trim().split(/\s+/)[3]), outer, obs);
  const p = text("provenance.txt");
  assert.match(p, /120 cells around the model are counted in the fit and are not in these files\. They add 30 to 60 nT \(mean size 45, standard deviation 11\.2\)/);
  // by hand: observed - predicted + outer = 32, 42, 48, 61; / 2; squares 256 + 441 + 576 + 930.25 = 2203.25 / 4 = 551; about their mean 45.75: 13.75^2 + 3.75^2 + 2.25^2 + 15.25^2 = 440.75 / 4 / 4 = 27.5
  assert.match(p, /Misfit without them: 551x the target; with the level fitted again: 28x the target/);
});
test("gravity says mGal; a model from an older engine says nothing", async () => {
  const g = await unzip(model({ outer: f32ToB64(outer) }, "grav"));
  assert.match(g("provenance.txt"), /They add 30 to 60 mGal/);
  const old = await unzip(model());
  assert.equal(old("_outer_cells.obs"), undefined);
  assert.doesNotMatch(old("provenance.txt"), /Outer cells/);
  assert.equal(decodeStationData(model().stationData).outer, null);
});
test("under the fit: magnetics and gravity with the amount, DC / IP in words, none for an imported section", () => {
  assert.match(src("components/InversionPanel.jsx"), /<OuterCells values=\{result\.outerPredicted\} unit=\{unit\} \/>/);
  assert.ok(src("components/InversionPanel.jsx").includes("outer: f32ToB64(result.outerPredicted)"));
  assert.match(src("components/DcipPanel.jsx"), /\{!imported && <OuterCells \/>\}/);
  assert.match(src("components/Dcip3dCard.jsx"), /<OuterCells className="cp-note" \/>/);
  assert.match(src("components/InversionOuter.jsx"), /if \(unit && !o\) return null;/);
});
