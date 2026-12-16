// TASKS.csv #4263 — the startup JavaScript was 1,895.6 kB against its 1,840 kB budget: #4244's label choices for the 3D View's surface samples (lib/viewer/sampleLabelChoices.js, imported by ViewerModule)
// took textAttrFieldGroups from lib/anomalyMap.js, which imports thresholds.js and geochem.js (about 55 kB with densityWeight.js and sampleLithology.js) into the first screen. The two text-field helpers
// now live in lib/textAttrFields.js (anomalyMap.js re-exports them). Pinned here as #4084's test does: the STATIC import graph from src/main.jsx must not reach the statistics modules.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { build } from "esbuild";
import { textAttrFields, textAttrFieldGroups } from "../src/lib/textAttrFields.js";
import * as anomalyMap from "../src/lib/anomalyMap.js";

const stubQuery = { name: "stub-query", setup(b) { b.onResolve({ filter: /\?(url|worker|raw|inline)/ }, (a) => ({ path: a.path, namespace: "stub" })); b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export default ''", loader: "js" })); } };

test("#4263 the startup import graph has no static path to anomalyMap.js, thresholds.js or geochem.js", { timeout: 120000 }, async () => {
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
  const bad = [...seen.keys()].filter((m) => /(^|\/)src\/lib\/(anomalyMap|thresholds|geochem)\.js$/.test(m));
  assert.deepEqual(bad.map(chain), [], "startup code must not import anomalyMap.js / thresholds.js / geochem.js (a small helper they hold belongs in a file of its own, as textAttrFields.js)");
  // the walk is not empty, and the label choices still reach the helpers by their small file
  assert.ok(seen.has("src/lib/textAttrFields.js") && seen.has("src/lib/viewer/sampleLabelChoices.js") && seen.size > 300, `the walk reached ${seen.size} modules`);
});

test("#4263 textAttrFields.js holds the two helpers, imports no statistics, and anomalyMap.js still exports them", () => {
  const s = fs.readFileSync(new URL("../src/lib/textAttrFields.js", import.meta.url), "utf8");
  const imports = [...s.matchAll(/^import .*?from "([^"]+)"/gm)].map((m) => m[1]);
  assert.deepEqual(imports.sort(), ["./labMetaFields.js", "./nullText.js"]);
  assert.equal(anomalyMap.textAttrFields, textAttrFields);
  assert.equal(anomalyMap.textAttrFieldGroups, textAttrFieldGroups);
  const l = fs.readFileSync(new URL("../src/lib/viewer/sampleLabelChoices.js", import.meta.url), "utf8");
  assert.match(l, /from "\.\.\/textAttrFields\.js"/);
  assert.ok(!/anomalyMap/.test(l));
});

test("#4263 the helpers behave as before", () => {
  const samples = [
    { attrs: { Lith1: "tuff", White_mica: "1", Num: "12", Cert: "A" } }, { attrs: { Lith1: "basalt", White_mica: "0", Num: "13", Cert: "A" } },
    { attrs: { Lith1: "tuff", White_mica: "NULL", Num: "14", Cert: "A" } },
  ];
  assert.deepEqual(textAttrFields(samples), ["Cert", "Lith1", "White_mica"], "a numeric column is not a text field; a 0 / 1 flag is");
  const g = textAttrFieldGroups(samples);
  assert.deepEqual(g.main, ["Lith1", "White_mica"]);
  assert.deepEqual(g.other, ["Cert"], "one value on every sample goes after the others");
});
