// TASKS.csv #6117 — the Newer holes pane's 3D part and its wiring (the figures: newerHoles6117.test.mjs)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const root = new URL("../", import.meta.url), read = (f) => readFileSync(new URL(f, root), "utf8");
const dir = new URL("node_modules/.cache/", root), file = new URL(`newerHolesView-${process.pid}.mjs`, dir);
mkdirSync(dir, { recursive: true });
writeFileSync(file, buildSync({ entryPoints: [fileURLToPath(new URL("src/modules/viewer/benchView.js", root))], bundle: true, write: false, format: "esm", platform: "node", loader: { ".js": "jsx" } }).outputFiles[0].text);
const { benchBlocks, benchGroup } = await import(pathToFileURL(fileURLToPath(file)).href);
rmSync(file);

const cells = [0, 10].flatMap((x) => [95, 85, 75].map((z) => ({ x, y: 0, z, dx: 10, dy: 10, dz: 10, value: z / 10 })));
const model = { id: "m", cells, min: 7, max: 10, threshold: 0 };

test("a bench shows the blocks that reach into it, each cut to it", () => {
  assert.equal(benchBlocks(model, 80, 90).length, 2);
  const two = benchBlocks(model, 82, 94); assert.equal(two.length, 4); // 12 m across two rows of blocks
  assert.deepEqual([...new Set(two.map((b) => +b.dz.toFixed(6)))].sort(), [4, 8]); assert.ok(two.every((b) => b.z - b.dz / 2 >= 82 && b.z + b.dz / 2 <= 94));
});

test("a block hidden by the model's own range stays hidden", () => {
  const hidden = benchBlocks({ ...model, threshold: 9 }, 80, 90);
  assert.equal(hidden.length, 0);
});

test("the group: the blocks where they are in the scene, the holes' dots on top", () => {
  globalThis.document = { createElement: () => ({ getContext: () => ({ beginPath() {}, arc() {}, fill() {} }) }) };
  const g = benchGroup(model, [{ x: 3, y: 4, z: 85, hole: 8 }], { lo: 80, hi: 90, origin: { x: 1, y: 2, z: 50 } }), boxes = g.children.find((o) => o.isInstancedMesh), dots = g.children.filter((o) => o.isPoints);
  delete globalThis.document;
  assert.equal(boxes.count, 2); assert.deepEqual([...boxes.instanceMatrix.array.slice(12, 15)], [-1, 35, 2]);
  assert.equal(dots.length, 2); const p = dots[1].geometry.attributes.position.array; assert.deepEqual([p[0], Math.round(p[1]), p[2]], [2, 40, -2]);
});

test("the pane takes from the store only what the store gives", () => {
  const taken = read("src/modules/viewer/panes/NewerHolesPane.jsx").match(/const \{ ([^}]+) \} = useStore\(\);/)[1].split(", "), store = read("src/lib/store.jsx"), given = store.slice(store.lastIndexOf("const value = "));
  assert.deepEqual(taken.filter((k) => !new RegExp("\\b" + k + "\\b").test(given)), []); // elementUnits was undefined: every comparison failed
});

test("wired: the card's square, the pane, the level plan at the bench, blast holes left out of Estimation", () => {
  assert.match(read("src/components/BlockModelCard.jsx"), /id: "newer", Icon: FileBarChart2, label: tr\("Newer holes"\)/);
  assert.match(read("src/components/BlockModelOne.jsx"), /pane: "newerHoles", ask: \["newer", m\.id\]/);
  assert.match(read("src/modules/ViewerModule.jsx"), /MODELLING_PANES = new Set\(\[[^\n]*"newerHoles"/); assert.match(read("src/modules/viewer/ModellingPanes.jsx"), /toolPane === "newerHoles"/);
  assert.match(read("src/modules/ViewerModule.jsx"), /\["level-plan-at"\]/); assert.match(read("src/components/LevelPlanWindow.jsx"), /at\?\.rl \?\? Math\.round\(defaultRl\)/);
  const g = read("src/components/GradeEstimationModal.jsx");
  assert.match(g, /noBlast \? allCollars\.filter\(\(c\) => !blastIds\.has\(c\.hole_id\)\)/); assert.match(g, /noBlast \? assaysProp\.filter\(\(a\) => !blastIds\.has\(a\.hole_id\)\)/);
  assert.match(g, /useState\(\(\) => keep\("withBlast", false\)\)/); // remembered as the QC choice is, off by default
  assert.match(g, /assayStamps\.whole\(assaysProp\)/); // of every row, or the new model said "assays changed" at once
  assert.match(g, /const settingsSig = [^\n]*includeQAQC, withBlast,/);
});
