// TASKS.csv #5671 — the startup JavaScript had passed its 1,840 kB budget again. A file the first screen reads one small function of is in startup WHOLE when
// anything loaded later uses the rest of it, so three moves took out about 21 kB: what a sculpt edit runs (useSculpt.js -> sculptActions.js, loaded with sculpt
// mode), the fault-side test with the triangle search (viewer/modelHelpers.js -> viewer/faultSide.js), and the cut-off reader the maps use (-> readCutoffs.js,
// so that the cut-off table stays out). Pinned as #4712's test does: the STATIC import graph from src/main.jsx must not reach them.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { build } from "esbuild";

const stubQuery = { name: "stub-query", setup(b) { b.onResolve({ filter: /\?(url|worker|raw|inline)/ }, (a) => ({ path: a.path, namespace: "stub" })); b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export default ''", loader: "js" })); } };
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const LAZY = {
  "src/lib/sculptActions.js": "what a sculpt edit runs (about 8 kB)", "src/lib/sculpt.js": "the sculpt maths",
  "src/lib/viewer/faultSide.js": "which side of a fault a point is on", "src/lib/meshQuery.js": "the triangle search (about 10 kB)",
  "src/lib/cutoffTable.js": "the cut-off table (about 3 kB)", "src/lib/readCutoffs.js": "the cut-off reader (in startup until #5779 moved the map layers' class test to graduatedClass.js)",
};

test("#5671 the startup import graph has no static path to the moved code", { timeout: 120000 }, async () => {
  const r = await build({
    entryPoints: ["src/main.jsx"], bundle: true, splitting: true, format: "esm", minify: false, metafile: true, write: false, outdir: "out", logLevel: "silent",
    loader: { ".jsx": "jsx", ".png": "dataurl", ".svg": "dataurl", ".woff2": "dataurl", ".woff": "dataurl", ".ttf": "dataurl", ".wasm": "empty", ".css": "empty" },
    define: { __GEOSTRIX_FEATURES__: '{"mineDesign":false}' }, external: ["electron", "fs", "path"], plugins: [stubQuery],
  });
  const inputs = r.metafile.inputs;
  const edges = (m) => (inputs[m]?.imports || []).filter((i) => i.kind === "import-statement" || i.kind === "require-call").map((i) => i.path);
  const seen = new Map([["src/main.jsx", null]]), q = ["src/main.jsx"];
  while (q.length) { const m = q.shift(); for (const p of edges(m)) if (inputs[p] && !seen.has(p)) { seen.set(p, m); q.push(p); } }
  const chain = (m) => { const c = []; for (let x = m; x; x = seen.get(x)) c.unshift(x); return c.join(" -> "); };
  const bad = Object.keys(LAZY).filter((m) => seen.has(m));
  assert.deepEqual(bad.map(chain), [], "these load on use: a static import from startup code puts them back in the first screen (" + bad.map((m) => LAZY[m]).join("; ") + ")");
  for (const m of Object.keys(LAZY)) assert.ok(inputs[m], `${m} exists (it is reachable by a dynamic import)`);
  for (const m of ["src/lib/useSculpt.js", "src/lib/viewer/modelHelpers.js", "src/lib/graduatedClass.js"]) assert.ok(seen.has(m), `${m} stays in startup`);
});

test("#5671 every caller of the viewer's domain helpers hands them pointInDomain", () => {
  const v = read("../src/modules/ViewerModule.jsx"), runs = read("../src/modules/viewer/modellingRuns.js");
  assert.match(v, /const filterRowsByDomain = \(rows, traces, getDepth, pointInDomain, domainIdOverride\) => \{/);
  const calls = [...runs.matchAll(/= filterRowsByDomain\(([^\n]*)\);/g)].map((m) => m[1]);
  assert.equal(calls.length, 4); for (const c of calls) assert.match(c, /, pointInDomain$/);
  assert.match(read("../src/modules/viewer/ModelCardParts.jsx"), /countCollarsInDomain\(d, pointInDomain\)/);
  assert.match(read("../src/components/StereonetModal.jsx"), /return domainFilter\([^\n]*, domainId, pointInDomain\);/);
  for (const f of ["modules/viewer/modellingRuns.js", "modules/viewer/ModelCardParts.jsx", "components/StereonetModal.jsx"]) assert.match(read(`../src/${f}`), /import \{ pointInDomain \} from "[^"]*viewer\/faultSide\.js";/, f);
});
