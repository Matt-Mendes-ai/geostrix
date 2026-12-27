// TASKS.csv #4125 and #4124 (#4107 sweep) — small text faults in 3D Modelling: the Block calculator said ppm for gold, geoML said 'start with
// Fast' and opened on Standard, Model from map sent the user to another tab with no way there, geoML's block note '(about N, not M)' and its
// 48.828125 m blocks, Estimation's unrounded 'Match' sizes, a 24-hour time beside the app's own clock; and the Grade shell said only in colour
// that it held under half of the composites above its cut-off.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gradeUnitLabel } from "../src/lib/geochemColumns.js";
import { surfaceOptionLabels } from "../src/lib/viewer/surfaceLabels.js";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("Block calculator: a precious metal stored in ppm reads g/t, as everywhere else", () => {
  assert.equal(gradeUnitLabel("Au", "ppm"), "g/t");
  assert.equal(gradeUnitLabel("Cu", "ppm"), "ppm");
  assert.match(src("components/BlockCalculatorModal.jsx"), /\(\$\{gradeUnitLabel\(x\.model\.params\.element \|\| x\.model\.params\.symbol \|\| "", x\.model\.params\.unit\)\}\)/);
});

test("geoML opens on Fast; its block sizes are rounded and the note has no '(about N, not M)'", () => {
  const p = src("components/PredictivePanel.jsx");
  assert.match(p, /const \[quality, setQuality\] = useState\("fast"\);/);
  assert.match(p, /c: \+Number\(b\.cell\)\.toFixed\(1\)/);
  assert.match(p, /tr\("\{n\} blocks of \{c\} m from \{k\} composites: \{element\} \{min\}–\{max\}\{unit\}\.", \{ n: cells\.length\.toLocaleString\(\), c: \+Number\(b\.cell\)\.toFixed\(1\)/); // #4137: now through tr()
  const g = src("components/GeomlBlockSize.jsx");
  assert.match(g, /tr\("\{c\} m blocks, about \{n\}: \{t\} more after training\.", \{ c: cellOf\(plan\)/); assert.match(g, /cellOf = \(plan\) => \+Number\(plan\.cell\)\.toFixed\(1\)/);
  assert.ok(!/not \{n0\}/.test(g));
});

test("Model from map with no map: a button opens Geological Mapping", () => {
  const m = src("components/MapModelPanel.jsx");
  assert.match(m, /const \{ modellingCodes: mcodes, goToModule \} = useStore\(\);/);
  assert.match(m, /onClick=\{\(\) => goToModule\("surface"\)\}>\{tr\("Open Geological Mapping"\)\}<\/button>/);
  assert.match(src("App.jsx"), /\{ id: "surface", label: "Geological Mapping"/); // the module id the button goes to
});

test("Estimation's 'Match' sizes are rounded to the centimetre", () => {
  assert.match(src("components/GradeEstimationModal.jsx"), /dx: \+L\.dx\.toFixed\(2\), dy: \+L\.dy\.toFixed\(2\), dz: \+L\.dz\.toFixed\(2\)/);
});

test("a repeated surface name carries its run's time as the app's clock writes it", () => {
  const iso = "2026-11-03T20:07:00";
  const L = surfaceOptionLabels([{ id: "a", name: "Top of UNIT-A", params: { generatedAt: iso } }, { id: "b", name: "Top of UNIT-A", params: { generatedAt: "2026-11-03T21:15:00" } }]);
  assert.equal(L.get("a"), `Top of UNIT-A (${new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })})`);
});

test("#4124 the Grade shell says in words when it holds under half of the composites above its cut-off", () => {
  const s = src("modules/viewer/panes/GradeShellPane.jsx");
  assert.match(s, /\{res\.insideLow && <div role="status" data-inside-low=""[^>]*>\{res\.thick \|\| res\.finer \/\* #5521 \*\/ \? tr\("Under half are inside: the cells are coarser than the runs\."\) [^:]*: tr\("Under half are inside: check the cut-off\."\)\}<\/div>\}/); // #4217: the run's own cause first
  assert.match(src("lib/paneSteps.js"), /insideLow: shellMisses\(surface\)/);
});
