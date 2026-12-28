// TASKS.csv #4264 — about 31 kB of first-screen JavaScript that only a later click uses now loads on first use (the startup bundle 1,839.3 -> about 1,808 kB; budget 1,840 kB). Found by diffing the
// minified bytes per source file of the startup chunks (sourcemaps) and asking, of each module only ViewerModule imports, whether the first screen calls it. Pinned as #4084's / #4263's tests do:
// the STATIC import graph from src/main.jsx (a dynamic import() is a chunk of its own) must not reach these modules, and ViewerModule loads each where it is used.
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { build } from "esbuild";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // TASKS.csv #5944

const stubQuery = { name: "stub-query", setup(b) { b.onResolve({ filter: /\?(url|worker|raw|inline)/ }, (a) => ({ path: a.path, namespace: "stub" })); b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export default ''", loader: "js" })); } };
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// module -> what it was in the startup bundle (minified bytes, from the sourcemap diff)
const LAZY = {
  "src/modules/viewer/surfaceChecksRun.js": "the topology check and the cross-cut, run by the two buttons (useSurfaceChecks.js kept the busy flags: 8.7 -> 1.5 kB)",
  "src/modules/viewer/ViewerPartsLate.jsx": "LayerQuickPanel and VoxelRangeRow (ViewerParts.jsx 43.2 -> 34.9 kB), and with them voxelOverlap.js, VoxelRangeNumber.jsx, targetModel.js, modelListName.js",
  "src/components/ModelResultBlock.jsx": "2.9 kB, the Result block of a model run",
  "src/components/GeomlResultBlock.jsx": "2.5 kB, the Result block of a geoML run",
  "src/modules/viewer/drillholeExport.js": "2.1 kB, the drillhole table export",
  "src/modules/viewer/OmfObjectRow.jsx": "2.0 kB, a row of the OMF list",
  "src/lib/modelCheck.js": "3.6 kB, the model check (blockToCells and modelledIntervals load when a unit layer or block model is added)",
  "src/lib/unitVolumes.js": "unitShell and meshVolume (blockUnitStats stays in blockUnitStats.js)",
  "src/lib/voxelOverlap.js": "0.8 kB, only the Min / Max row",
  "src/components/VoxelRangeNumber.jsx": "0.4 kB, only the Min / Max row",
  "src/lib/surfaceDiagramRows.js": "TASKS.csv #4203: the Geochem diagrams' view of the surface samples (GeochemModule is a lazy tab)",
};

test("#4264 the startup import graph has no static path to the modules that load on use", { timeout: 120000 }, async () => {
  const r = await build({
    entryPoints: ["src/main.jsx"], bundle: true, splitting: true, format: "esm", minify: false, metafile: true, write: false, outdir: "out", logLevel: "silent",
    loader: { ".jsx": "jsx", ".png": "dataurl", ".svg": "dataurl", ".woff2": "dataurl", ".woff": "dataurl", ".ttf": "dataurl", ".wasm": "empty", ".css": "empty" },
    define: { __GEOSTRIX_FEATURES__: '{"mineDesign":false}' }, external: ["electron", "fs", "path" /* #4829: the OpenJPEG glue's Node branch (loaded on use) */], plugins: [stubQuery],
  });
  const inputs = r.metafile.inputs;
  const edges = (m) => (inputs[m]?.imports || []).filter((i) => i.kind === "import-statement" || i.kind === "require-call").map((i) => i.path);
  const seen = new Map([["src/main.jsx", null]]), q = ["src/main.jsx"];
  while (q.length) { const m = q.shift(); for (const p of edges(m)) if (inputs[p] && !seen.has(p)) { seen.set(p, m); q.push(p); } }
  const chain = (m) => { const c = []; for (let x = m; x; x = seen.get(x)) c.unshift(x); return c.join(" -> "); };
  const bad = Object.keys(LAZY).filter((m) => seen.has(m));
  assert.deepEqual(bad.map(chain), [], "these load on use: a static import from startup code puts them back in the first screen (" + bad.map((m) => LAZY[m]).join("; ") + ")");
  for (const m of Object.keys(LAZY)) assert.ok(inputs[m], `${m} exists (it is reachable by a dynamic import)`);
  // what stays at once is small and reachable
  for (const m of ["src/lib/blockUnitStats.js"]) assert.ok(seen.has(m), `${m} is read at once by the 3D View`); // aboveTops.js: since #5301 only the Modelled layer reads it, loaded on use
  assert.ok(seen.size > 300, `the walk reached ${seen.size} modules`);
});

test("#4264 ViewerModule loads each where it is used", () => {
  const v = viewerWithSidebar();
  assert.match(v, /const ModelResultBlock = lazyPart\(\(\) => import\("(\.\.\/)+components\/ModelResultBlock\.jsx"\)\)/);
  assert.match(v, /const GeomlResultBlock = lazyPart\(\(\) => import\("(\.\.\/)+components\/GeomlResultBlock\.jsx"\)\)/);
  assert.match(v, /const LayersPanel = lazyPart\(\(\) => import\("\.\/viewer\/LayersPanel\.jsx"\)\)/); // #5945: OmfObjectRow and LayerQuickPanel come with it
  assert.doesNotMatch(read("../src/modules/ViewerModule.jsx"), /^import .*(LayerQuickPanel|ViewerPartsLate)/m);
  assert.match(v, /const VoxelRangeRow = lazyPart\(\(\) => import\("\.\/viewer\/ViewerPartsLate\.jsx"\), \(m\) => \(\{ default: m\.VoxelRangeRow \}\)\)/);
  assert.match(v, /\(await import\("\.\/viewer\/drillholeExport\.js"\)\)\.exportDrillholeTablesWith\(/);
  assert.match(v, /\(await import\("\.\.\/lib\/modelCheck\.js"\)\)\.blockToCells\(lb\.block, lb\.origin\)/);
  assert.match(read("../src/modules/viewer/sectionPayload.js"), /\(await import\("\.\.\/\.\.\/lib\/modelCheck\.js"\)\)\.modelledIntervals\(lb\.block, samples\)/); // #5301: the Modelled layer moved there, as it was
  assert.match(read("../src/modules/viewer/importSolid.js"), /const \{ unitSolid, volumeUnits, tooThin, shellRecord, meshVolume \} = await import\("\.\.\/\.\.\/lib\/unitVolumes\.js"\)/);
  assert.match(v, /const addModelledLayer = async \(\) => \(await import\("\.\/viewer\/sectionPayload\.js"\)\)\.addModelledLayerWith\(\{/, "loaded when pressed (#5301)");
  assert.ok(!/^import .*from "\.\.\/lib\/(modelCheck|unitVolumes)\.js"/m.test(v) && !/^import .*viewer\/(drillholeExport|OmfObjectRow)\.jsx?"/m.test(v));
  const h = read("../src/modules/viewer/useSurfaceChecks.js");
  assert.equal((h.match(/await import\("\.\/surfaceChecksRun\.js"\)/g) || []).length, 2, "both buttons load it when pressed");
  assert.ok(!/from "three"/.test(h), "the hook holds no three.js work");
});

test("#4264 the moved code is the same code: the sidebar parts keep their exports, the block model card reads VoxelRangeRow from the new file", () => {
  const late = read("../src/modules/viewer/ViewerPartsLate.jsx"), parts = read("../src/modules/viewer/ViewerParts.jsx");
  assert.match(late, /export function LayerQuickPanel\(/);
  assert.match(late, /export function VoxelRangeRow\(/);
  assert.ok(!/function LayerQuickPanel\(|function VoxelRangeRow\(/.test(parts));
  assert.match(geophysicsSource(), /import \{ BandBadge, SameCells, VoxelRangeRow \} from "\.\.\/modules\/viewer\/ViewerPartsLate\.jsx"/);
  const run = read("../src/modules/viewer/surfaceChecksRun.js");
  assert.match(run, /export async function topologyCheckRun\(/);
  assert.match(run, /export async function crossCutRun\(/);
  assert.equal(read("../src/lib/aboveTops.js").match(/export const ABOVE_TOPS = "above tops"/)?.length, 1);
  assert.match(read("../src/lib/modelCheck.js"), /export \{ ABOVE_TOPS \};/);
  assert.match(read("../src/lib/unitVolumes.js"), /export \{ blockUnitStats \} from "\.\/blockUnitStats\.js";/);
});
