// TASKS.csv #5290 (C) — the Grade shell pane's Cut-off step: a ghost shell at the cut-off being typed, from a coarse IDW field kept in a worker and
// re-cut per cut-off, following the box as it is typed. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { previewFieldOpts, cutMesh, makeDraft, PREVIEW_FIELD_NODES } from "../src/lib/viewer/shellCutPreview.js";
import { estimateDenseGrid } from "../src/lib/estimation.js";
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("C: the preview field stays under its node cap, interpolates with IDW, and its cut is a closed shell around the high composites in the view's frame", () => {
  const pts = [];
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) for (let k = 0; k < 9; k++) {
    const x = 1000 + i * 10, y = 2000 + j * 10, z = 300 + k * 10, d = Math.hypot(x - 1040, y - 2040, z - 340);
    pts.push({ x, y, z, value: d < 20 ? 5 : 0.1, length: 2 });
  }
  const opts = previewFieldOpts(pts, { cellSize: 2, searchRadius: 15, padding: 0, method: "ok" });
  assert.equal(opts.method, "idw2"); // kriging's fit is the run's
  const n = (b, c) => Math.round((b.xmax - b.xmin) / c) * Math.round((b.ymax - b.ymin) / c) * Math.round((b.zmax - b.zmin) / c);
  assert.ok(n(opts.bounds, opts.cellSize.dx) <= PREVIEW_FIELD_NODES * 1.1, `${n(opts.bounds, opts.cellSize.dx)} nodes`);
  assert.equal(previewFieldOpts([], {}), null);
  const g = estimateDenseGrid(pts, { ...previewFieldOpts(pts, { cellSize: 5, searchRadius: 15 }) });
  const origin = { x: 1000, y: 2000, z: 300 };
  const m = cutMesh(g, 1, origin);
  assert.ok(m.faces > 20 && m.index.length === m.faces * 3 && m.positions.length === m.vertices * 3);
  // in the view's frame: x east of the origin, y up, z = -(north): the shell's centre near (40, 40, -40)
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < m.vertices; i++) { cx += m.positions[3 * i]; cy += m.positions[3 * i + 1]; cz += m.positions[3 * i + 2]; }
  cx /= m.vertices; cy /= m.vertices; cz /= m.vertices;
  assert.ok(Math.abs(cx - 40) < 5 && Math.abs(cy - 40) < 5 && Math.abs(cz + 40) < 5, `${cx} ${cy} ${cz}`);
  assert.ok(cutMesh(g, 3, origin).vertices < cutMesh(g, 0.5, origin).vertices); // a higher cut-off, a smaller shell
});

test("C: the typed cut-off is a small store: a change tells its subscribers once, the same value or an unsubscribed listener is not told", () => {
  const d = makeDraft(), heard = [];
  const off = d.subscribe(() => heard.push(d.get()));
  d.set(0.5); d.set(0.5); d.set(1.2);
  off(); d.set(null);
  assert.deepEqual(heard, [0.5, 1.2]);
  assert.equal(d.get(), null);
});

test("wiring (C): the ghost only while the Cut-off step is open, never a surface or a pick target, disposed; lazy", () => {
  const sh = src("modules/viewer/useShellCutPreview.js");
  assert.doesNotMatch(sh, /setImplicitSurfaces|implicitMeshesRef|setNotices|storeProject/);
  assert.match(sh, /mesh\.raycast = \(\) => \{\};/);
  assert.match(sh, /return \(\) => \{ g\.remove\(mesh\); geo\.dispose\(\); mat\.dispose\(\); \};/);
  const pane = src("modules/viewer/panes/GradeShellPane.jsx");
  assert.match(pane, /enabled: toolPane === "shell" && cutOn && !numericBusy/);
  assert.match(pane, /onFocus: \(\) => setCutOn\(true\), onBlur: \(e\) => setCutOn\(!!e\.relatedTarget\?\.closest\?\.\("\[data-cut-off\]"\)\)/); // #5779: while the box or its buttons are in use
  // the preview at the end of the Cut-off step, following the box as it is typed without re-rendering the pane
  const cut = pane.slice(pane.indexOf('{ key: "element"'), pane.indexOf('{ key: "shape"'));
  assert.match(cut, /<div \{\.\.\.inUse\} role="group" aria-label=\{tr\("Cut-off"\)\} onInput=\{\(e\) => \{ const r = parseDecimal\(e\.target\.value\); draft\.current\.set\(r\.ok && !r\.empty \? r\.value : null\); \}/);
  assert.match(cut, /onBlur=\{\(e\) => \{ draft\.current\.set\(null\); inUse\.onBlur\(e\); \}\}/);
  assert.match(cut, /<ShellCutPreview \{\.\.\.shellPreview\} along=\{follow \? along\.run\(\) : null\} \/>/ /* #5990 */);
  assert.doesNotMatch(pane, /useState\([^)]*\)[^\n]*draft/i); // the draft is not pane state
  assert.match(sh, /const typed = useSyncExternalStore\(draft\.subscribe, draft\.get\);/);
  assert.match(sh, /createElement\(StepPreview, \{ preview/); // the one Preview slot: tagged Approximate, Cancel while a stale one runs
  // NumberInput (in the startup bundle) is unchanged: the box's own input / blur events bubble to the label
  assert.doesNotMatch(src("components/NumberInput.jsx"), /onDraft|#5290/);
  assert.match(sh, /import \{ StepPreview \} from "\.\.\/\.\.\/components\/StepDialog\.jsx";/);
  for (const f of ["lib/viewer/shellCutPreview.js", "lib/viewer/shellCut.worker.js", "modules/viewer/useShellCutPreview.js"]) {
    for (const eager of ["App.jsx", "main.jsx", "lib/store.jsx", "modules/viewer/ModellingSidebar.jsx", "modules/viewer/ModellingToolPart.jsx", "modules/viewer/ModellingModelPart.jsx", "modules/ViewerModule.jsx"]) assert.doesNotMatch(src(eager), new RegExp(f.split("/").pop().replace(/\./g, "\\.")), `${eager} imports ${f}`);
  }
});
