// TASKS.csv #4260 (Kendal review, 3D Modelling A) — (3) the trend helper's line under a refused typed value kept the old direction, and a tilt of
// 0.5 printed as 1°; (5) the trend disc and the clicked points were hidden under an opaque terrain, the points left no mark; (6) two doors for one
// import; (10) a second guided build added a second 'Base of …' beside the first; (11) the Guide's 'holes {s} m apart' is the spacing at half depth.
// Synthetic and source checks.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { candidateNumbers } from "../src/lib/trendCandidates.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("#4260 (3) a refused typed value hides the old direction; a gentle tilt to its tenth", () => {
  assert.match(candidateNumbers({ dip: 0.5, dipAzimuth: 188 }), /dip 0\.5° → 188°/);
  assert.match(candidateNumbers({ dip: 38.4, dipAzimuth: 188 }), /dip 38° → 188°/);
  const n = read("../src/components/NumberInput.jsx");
  assert.match(n, /onInvalid = null \}\) \{/);
  assert.match(n, /useEffect\(\(\) => \{ const b = !!error; if \(b !== bad\.current\) \{ bad\.current = b; if \(onInvalid\) onInvalid\(b\); \} \}, \[error\]\);/); // a listener, not an action: no optional call (everyActionDoes4107)
  const t = read("../src/modules/viewer/TrendHelper.jsx");
  assert.equal((t.match(/onInvalid=\{\(b\) => setRefused\(\(p\) => \(\{ \.\.\.p, (dip|dipDir): b \}\)\)\}/g) || []).length, 2);
  assert.match(t, /how === "type" && typedCand && !refused\.dip && !refused\.dipDir && <div/);
});

test("#4260 (5) the disc draws over the terrain and each clicked point gets a mark", () => {
  const t = read("../src/modules/viewer/TrendHelper.jsx");
  assert.match(t, /depthWrite: false, depthTest: false \/\* #4260 \(5\)/);
  assert.match(t, /new THREE\.PointsMaterial\(\{ color: colors\.info, size: 9, sizeAttenuation: false, depthTest: false, transparent: true \}\)/);
  assert.match(t, /\}, \[picks, sceneRef, originRef\]\);/);
  assert.match(read("../src/modules/viewer/panes/SettingsPane.jsx"), /worldPointFromHits=\{worldPointFromHits\} originRef=\{originRef\}/);
});

test("#4260 (6) (11) one door for the lithology import, and the Guide says where the spacing is measured", () => {
  for (const p of ["CodesPane", "CorrelationPane", "ImplicitPane", "LithoGroupsPane", "StackPane"]) {
    const s = read(`../src/modules/viewer/panes/${p}.jsx`);
    assert.ok(s.includes('tr("No lithology log yet: import one (Add data).")'), p);
    assert.ok(!s.includes("Add layer › Lithology"), p);
  }
  const g = read("../src/lib/guide/guideSteps.js");
  assert.ok(g.includes('tr("Cells of {x} m suit holes {s} m apart at half depth."'));
  assert.ok(g.includes('tr("Cells {x} m, holes {s} m apart at half depth: model less."'));
});

test("#4260 (10) a guided card built again replaces the surface it built before (by id, never a hand-built one)", () => {
  const s = read("../src/modules/viewer/guided/GuidedTool.jsx");
  assert.match(s, /const builtByCard = new Map\(\);/);
  assert.match(s, /const old = made\.map\(\(s\) => builtByCard\.get\(`\$\{tool\.id\}\|\$\{s\.name\}`\)\)\.filter\(\(id\) => id && !madeIds\.has\(id\) && now\.has\(id\)\);/);
  assert.match(s, /if \(old\.length\) api\.removeSurfaces\?\.\(old\);/);
  assert.match(read("../src/modules/ViewerModule.jsx"), /removeSurfaces \/\* #4260 \(10\)/);
});
