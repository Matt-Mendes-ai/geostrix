// TASKS.csv #4259 (Kendal review, Modelling A) — an Explicit surface trimmed at a fault said 'Built through 5 points' when only 2 of the 5 lay
// in the kept block (the others beside the fault's end: kept by the fit, their part trimmed away). The inputs on the kept mesh are counted
// and said beside the fit's count. And Draw a section, armed from a 3D Modelling pane, says so in the view. Synthetic points and fault.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inputsOnMesh, trimAtFault } from "../src/lib/explicitTrim.js";
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// a flat 10 m grid surface 0..200 x 0..200 at z = 100, and a vertical fault plane x = 100 over y 0..200, z 0..200
function grid() {
  const positions = [], indices = [], n = 21;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) positions.push(i * 10, j * 10, 100);
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; indices.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  return { positions: Float64Array.from(positions), indices: Uint32Array.from(indices), cell: 10 };
}
const fault = { positions: Float64Array.from([100, -10, 0, 100, 210, 0, 100, 210, 200, 100, -10, 200]), indices: Uint32Array.from([0, 1, 2, 0, 2, 3]) };

test("#4259 the inputs on the kept block are counted; those on the trimmed side are not", () => {
  const picks = [{ x: 20, y: 50, z: 100 }, { x: 160, y: 40, z: 100 }, { x: 150, y: 150, z: 100 }, { x: 180, y: 120, z: 100 }, { x: 40, y: 170, z: 100 }];
  const whole = grid();
  assert.equal(inputsOnMesh(picks, whole), 5, "all on the untrimmed surface");
  const plus = trimAtFault(whole, fault, 1), minus = trimAtFault(whole, fault, -1);
  assert.ok(plus.trim.changed && minus.trim.changed);
  const a = inputsOnMesh(picks, plus), b = inputsOnMesh(picks, minus);
  assert.deepEqual([a, b].sort(), [2, 3], `${a} / ${b}`);
  assert.equal(inputsOnMesh([{ x: 20, y: 50, z: 140 }], whole), 0, "40 m off the surface is not on it");
});

test("#4259 wiring: the short status says it; the view says Draw section is armed", () => {
  const p = src("components/ExplicitSurfacePanel.jsx");
  assert.ok(p.includes("const short = first + blockNote +"));
  assert.ok(src("lib/explicitTrim.js").includes("inBlock: inputsOnMesh(used, res), inputs: used.length"));
  const v = src("modules/ViewerModule.jsx");
  assert.ok(v.includes('{bentPoints ? tr("Click points.") : sectionPreview ? tr("Click the end of the section.") : tr("Click the start of the section.")}<BentLineButtons'));
  assert.match(v, /sectionTopView\(camState\.current, cameraRef\.current, setNotices\); setSectionMode\(true\);/);
});
