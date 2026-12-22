// TASKS.csv #4712 — the startup JavaScript was 1,839.9 of its 1,840 kB budget. Three blocks that only a later click runs now load on first use, moved
// as they were (same text): the Python engine's jobs (desktop.js -> desktopJobs.js; the connection, ensureSidecarUp and pythonHealth stay for the
// status bar), the 3D View's sample loaders (ViewerModule -> viewer/sampleExtras.js) and its five vector writers (-> viewer/vectorExport.js).
// Pinned as #4264's test does: the STATIC import graph from src/main.jsx must not reach them, and each caller loads them where it is used.
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { build } from "esbuild";

const stubQuery = { name: "stub-query", setup(b) { b.onResolve({ filter: /\?(url|worker|raw|inline)/ }, (a) => ({ path: a.path, namespace: "stub" })); b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export default ''", loader: "js" })); } };
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const LAZY = {
  "src/lib/desktopJobs.js": "the engine's jobs: start, poll, cancel, results, the geophysics runners, the implicit model (about 6 kB)",
  "src/modules/viewer/sampleExtras.js": "the sample loaders (about 6.6 kB)",
  "src/modules/viewer/vectorExport.js": "the Shapefile / GeoPackage / KML / DXF / GOCAD writers (about 5.3 kB)",
};

test("#4712 the startup import graph has no static path to the moved blocks", { timeout: 120000 }, async () => {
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
  assert.ok(seen.has("src/lib/desktop.js"), "desktop.js itself stays in startup (the status bar, autosave, the menus)");
  assert.ok(seen.size > 300, `the walk reached ${seen.size} modules`);
});

test("#4712 the jobs left desktop.js whole; the connection stayed", () => {
  const d = read("../src/lib/desktop.js"), j = read("../src/lib/desktopJobs.js");
  for (const f of ["runSidecarJobKind", "startSidecarJob", "pythonImplicitModel", "decodeBinaryCells", "abandonSidecarJob", "sidecarJobResult", "runPfieldsJob"]) {
    assert.ok(!new RegExp(`(function|const) ${f}\\b|\\b${f}\\(`).test(d), `${f} is not in desktop.js`);
    assert.ok(new RegExp(`(function|const) ${f}\\b`).test(j), `${f} is in desktopJobs.js`);
  }
  for (const f of ["sidecarJson", "sidecarBase", "sidecarHeaders", "ensureSidecarUp", "formatSidecarErrorDetail"]) assert.match(d, new RegExp(`export (async )?(function|const) ${f}\\b`), `${f}: desktop.js, shared`);
  assert.match(d, /export async function pythonHealth\(\)/);
  assert.match(j, /import \{ sidecarJson, sidecarBase, sidecarHeaders, ensureSidecarUp, formatSidecarErrorDetail, SIDECAR_UNREACHABLE, DEV_PIP_HINT \} from "\.\/desktop\.js";/);
});

test("#4712 ViewerModule loads the sample loaders and the writers where they are used, with the values they read before", () => {
  const v = viewerWithSidebar();
  assert.match(v, /const loadSampleBound = async \(which, bound\) => \(await import\("\.\/viewer\/sampleExtras\.js"\)\)\.loadSampleBound\(which, bound, \{ loadSampleProject, surfaceElements, assayElements, showOnLoad, sampleLithOnly, importStateRef, setTaskProgress, voxelCellBudget \}\);/);
  assert.match(v, /const vectorExport = \(name\) => async \(\.\.\.a\) => \(await import\("\.\/viewer\/vectorExport\.js"\)\)\.vectorExporters\(\{ project, setNotices, buildVectorFeatures \}\)\[name\]\(\.\.\.a\);/);
  for (const n of ["exportVectorShapefile", "exportVectorGeoPackage", "exportVectorKML", "exportVectorDXF", "exportVectorGocad"]) assert.ok(v.includes(`${n} = vectorExport("${n}")`), n);
  assert.ok(!/^import [^\n]*from "[^"]*(sampleExtras|vectorExport|desktopJobs)\.js"/m.test(v), "no static import of the moved blocks");
  const s = read("../src/modules/viewer/sampleExtras.js"), e = read("../src/modules/viewer/vectorExport.js");
  assert.match(s, /export const loadSampleBound = async \(which, \{ store, setNotices, [^\n]*untilShown \}, \{ loadSampleProject, [^\n]*voxelCellBudget \}\) => \{/);
  assert.match(e, /export function vectorExporters\(\{ project, setNotices, buildVectorFeatures \}\) \{/);
  assert.match(e, /return \{ exportVectorShapefile, exportVectorGeoPackage, exportVectorKML, exportVectorDXF, exportVectorGocad \};/);
});

test("#4712 every engine caller imports the jobs from desktopJobs.js, none from desktop.js", () => {
  const moved = /\b(sidecarPlanPotential|sidecarStartPotentialJob|sidecarStartDcipJob|sidecarPlanDcip3d|sidecarStartDcip3dJob|sidecarJobStatus|decodeBinaryCells|sidecarJobResult|sidecarCancelJob|abandonSidecarJob|startSidecarJob|JOB_POLL_MAX_MISSES|runPfieldsJob|runEm1dJob|runTem1dJob|runStructfitJob|pythonImplicitModel)\b/;
  const walk = (dir) => fs.readdirSync(new URL(dir, import.meta.url), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}${d.name}/`) : /\.(js|jsx)$/.test(d.name) ? [`${dir}${d.name}`] : []));
  const bad = walk("../src/").filter((f) => (read(f).match(/^import \{[^}]*\} from "[^"]*\/desktop\.js";/gm) || []).some((l) => moved.test(l)));
  assert.deepEqual(bad, []);
});

// found live (2026-12-14): the moved code kept ViewerModule's "../lib/…" dynamic imports, one folder too shallow from src/modules/viewer/, so
// opening a bundled sample failed (Vite: "Failed to resolve import") and the production build stopped. Every relative import must exist.
test("#4712 every relative import in the moved modules points at a file that exists", async () => {
  const fs = await import("node:fs"), path = await import("node:path"), { fileURLToPath } = await import("node:url");
  for (const rel of ["../src/modules/viewer/sampleExtras.js", "../src/modules/viewer/vectorExport.js", "../src/lib/desktopJobs.js"]) {
    const file = fileURLToPath(new URL(rel, import.meta.url)), text = fs.readFileSync(file, "utf8");
    const specs = [...text.matchAll(/(?:import\(\s*|from\s+)"(\.{1,2}\/[^"]+)"/g)].map((m) => m[1]);
    assert.ok(specs.length > 0, rel);
    for (const s of specs) assert.ok(fs.existsSync(path.resolve(path.dirname(file), s)), `${rel}: ${s}`);
  }
});
