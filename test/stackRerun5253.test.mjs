// TASKS.csv #5253 (Main's OK, 2026-12-19) — a new run of a Strat. stack shows its own surfaces and hides (never deletes) the earlier run's of the
// same stack, said in one line with Undo; Ctrl+Z of the run shows them again, Redo hides them again. Imported surfaces, other stacks and
// other runs are untouched. Synthetic surfaces only.
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stackRerunHide, hideForRun, showHiddenBy, hideAgainFor, needsRerun, followUndo } from "../src/lib/viewer/stackRerun.js";

const KEY = "stack:LST|MDS|SST|VOL", NAMES = ["Top of SST", "Top of LST", "Top of MDS", "Top of VOL"];
const surf = (id, name, params, extra = {}) => ({ id, name, visible: true, params, ...extra });
const run = (runId, stack, names = NAMES, extra = {}) => names.map((n, i) => surf(`${runId}_${i}`, n, { runId, ...(stack ? { stack } : {}) }, extra));

test("#5253 the earlier run of the same stack is hidden; the new run, other stacks, other runs and imports are not", () => {
  const old = run("gempy_1", KEY);
  const other = run("gempy_2", "stack:LST|SST", ["Top of SST", "Top of LST"]);
  const single = [surf("one", "Top of SST", { runId: "gempy_3" })]; // an Implicit run of one unit
  const imported = [surf("imp", "Top of SST", { tool: "import" })];
  const now = run("gempy_9", KEY);
  const all = [...old, ...other, ...single, ...imported, ...now];
  assert.deepEqual(stackRerunHide(all, { key: KEY, runId: "gempy_9", names: NAMES }).sort(), old.map((s) => s.id).sort());
});

test("#5253 surfaces the user already hid stay out of it", () => {
  const old = run("gempy_1", KEY); old[1].visible = false;
  const ids = stackRerunHide([...old, ...run("gempy_9", KEY)], { key: KEY, runId: "gempy_9", names: NAMES });
  assert.deepEqual(ids.sort(), [old[0].id, old[2].id, old[3].id].sort());
});

test("#5253 an older project (no stack key): only a run with exactly these surface names counts as this stack", () => {
  const legacy = run("gempy_1", null); // same names, no key
  const partial = run("gempy_2", null, ["Top of SST", "Top of LST"]); // a smaller stack sharing units
  const wider = run("gempy_3", null, [...NAMES, "Top of SLT"]); // a wider stack
  const ids = stackRerunHide([...legacy, ...partial, ...wider, ...run("gempy_9", KEY)], { key: KEY, runId: "gempy_9", names: NAMES });
  assert.deepEqual(ids.sort(), legacy.map((s) => s.id).sort());
  // a run with a key never matches by names
  assert.deepEqual(stackRerunHide([...run("gempy_4", "stack:OTHER"), ...run("gempy_9", KEY)], { key: KEY, runId: "gempy_9", names: NAMES }), []);
});

test("#5253 hide, Undo (the notice), Ctrl+Z and Redo", () => {
  const old = run("gempy_1", KEY), now = run("gempy_9", KEY);
  const ids = stackRerunHide([...old, ...now], { key: KEY, runId: "gempy_9", names: NAMES });
  const hidden = hideForRun([...old, ...now], ids, "gempy_9");
  assert.ok(hidden.filter((s) => ids.includes(s.id)).every((s) => s.visible === false && s.hiddenByRun === "gempy_9"));
  assert.ok(hidden.filter((s) => !ids.includes(s.id)).every((s) => s.visible === true && !("hiddenByRun" in s)));
  // the notice's Undo: shown again, the mark cleared, the new run kept
  const undone = showHiddenBy(hidden, ["gempy_9"], { clear: true });
  assert.deepEqual(undone.ids.sort(), ids.sort());
  assert.ok(undone.list.every((s) => s.visible === true && !("hiddenByRun" in s)));
  // Ctrl+Z takes the run away: what it hid comes back, marked, so a Redo hides it again
  const z = showHiddenBy(hidden.filter((s) => s.params.runId !== "gempy_9"), ["gempy_9"]);
  assert.ok(z.list.every((s) => s.visible === true && s.hiddenByRun === "gempy_9"));
  const redo = hideAgainFor([...z.list, ...now], ["gempy_9"]);
  assert.deepEqual(redo.ids.sort(), ids.sort());
  assert.ok(redo.list.filter((s) => ids.includes(s.id)).every((s) => s.visible === false));
  // nothing to do: the same list back
  const none = showHiddenBy(now, ["gempy_1"]);
  assert.equal(none.list, now); assert.deepEqual(none.ids, []);
});

test("#5253 wiring: the stack run tags and hides, the notice has an Undo action, Ctrl+Z / Redo follow, notices draw the button", () => {
  const runs = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(runs, /stackOpts\.incropStack\?\.key \? \{ stack: stackOpts\.incropStack\.key \} : \{\}/, "each surface of a stack run carries its key");
  assert.match(runs, /stackRerunHide\(/);
  const key = "Hid {n} surface(s) of this stack's last run.";
  assert.ok(runs.includes(`notice("${key}"`));
  assert.match(runs, /action: \{ label: tr\("Undo"\), run: /);
  for (const l of ["es", "pt", "fr", "ar"]) assert.ok(key in JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8")), l);
  const undo = readFileSync(new URL("../src/modules/viewer/surfaceUndo.js", import.meta.url), "utf8");
  // startup does not pay for it: surfaceUndo (loaded with the 3D view) imports the helper only when a surface needs it
  assert.doesNotMatch(undo, /^import[^\n]*stackRerun/m);
  assert.match(undo, /if \(cur\.some\(\(s\) => s\?\.hiddenByRun\)\) import\("\.\.\/\.\.\/lib\/viewer\/stackRerun\.js"\)\.then\(\(m\) => m\.followUndo\(\{ cur, gone, back, setImplicitSurfaces, meshesRef: implicitMeshesRef \}\)\)/);
  for (const f of ["src/modules/viewer/ModellingSidebar.jsx", "src/modules/viewer/ModellingToolPart.jsx", "src/modules/viewer/ModellingModelPart.jsx", "src/modules/ViewerModule.jsx", "src/modules/viewer/NoticeLine.jsx", "src/modules/viewer/useModelling.js"]) assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), "utf8"), /stackRerun/, f);
  const line = readFileSync(new URL("../src/modules/viewer/NoticeLine.jsx", import.meta.url), "utf8");
  assert.match(line, /<button type="button" className="gs-btn gs-btn--sm" onClick=\{action\.run\}>/, "a real button: in the tab order, Enter / Space");
  const vm = viewerWithSidebar();
  assert.match(line, /action=\{n\?\.action\}/, "the Recent messages line");
  assert.match(vm, /setToast\(\{ text: noticeText\(last\), brief, level, key, action: last\?\.action, /, "the toast");
  assert.match(vm, /onFocus=\{holdToast\} onBlur=\{releaseToast\}/, "keyboard focus holds the toast as the pointer does");
  assert.match(vm, /toast\.action && <button type="button" className="gs-btn gs-btn--sm" onClick=\{\(\) => \{ toast\.action\.run\(\); setToast\(null\); \}\}/);
});

test("#5253 Ctrl+Z / Redo before any stack run has hidden anything: no surface is marked, so the helper is not loaded and nothing changes", () => {
  const plain = [{ id: "a", params: { runId: "gempy_1" } }, { id: "b", params: { tool: "import" } }];
  assert.equal(needsRerun(plain, ["gempy_1"], []), false);
  assert.equal(needsRerun(plain, [], ["gempy_1"]), false);
  assert.equal(needsRerun(plain, [], []), false);
  // a mark from another run does not count; one from a run taken away or brought back does
  const marked = [...plain, { id: "c", visible: false, hiddenByRun: "gempy_7", params: { runId: "gempy_0" } }];
  assert.equal(needsRerun(marked, ["gempy_1"], []), false);
  assert.equal(needsRerun(marked, ["gempy_7"], []), true);
  assert.equal(needsRerun(marked, [], ["gempy_7"]), true);
});

test("#5253 followUndo: Ctrl+Z of a stack run shows what it hid (and its meshes), Redo hides it again; nothing marked, nothing set", () => {
  const old = run("gempy_1", KEY), now = run("gempy_9", KEY);
  const hidden = hideForRun([...old, ...now], old.map((s) => s.id), "gempy_9");
  const meshesRef = { current: Object.fromEntries(hidden.map((s) => [s.id, { visible: s.visible }])) };
  let state = hidden.filter((s) => s.params.runId !== "gempy_9"); // the history took the run away
  const set = (f) => { state = f(state); };
  assert.equal(followUndo({ cur: hidden, gone: new Set(now.map((s) => s.id)), back: [], setImplicitSurfaces: set, meshesRef }), true);
  assert.ok(state.every((s) => s.visible === true) && old.every((s) => meshesRef.current[s.id].visible === true));
  state = [...state, ...now]; // Redo brings it back
  assert.equal(followUndo({ cur: state.filter((s) => s.params.runId !== "gempy_9"), gone: new Set(), back: now.map((entry) => ({ entry })), setImplicitSurfaces: set, meshesRef }), true);
  assert.ok(old.every((s) => state.find((x) => x.id === s.id).visible === false && meshesRef.current[s.id].visible === false));
  let called = false;
  assert.equal(followUndo({ cur: now, gone: new Set([now[0].id]), back: [], setImplicitSurfaces: () => { called = true; }, meshesRef }), false);
  assert.equal(called, false);
});
