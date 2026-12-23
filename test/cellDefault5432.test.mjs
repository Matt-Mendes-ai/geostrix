// TASKS.csv #5432 — a 3D DC / IP run's default cell is half the electrode spacing (at a cell of one spacing the calculated readings
// are 5-11 % off and the model bends to fit), falling back to the spacing when that run is estimated too large for the computer
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { suggest3d, planDefaultCell, aboveTarget } from "../src/lib/dcip3d.js";
import { suggestArrayMesh } from "../src/lib/dcipArray.js";

const lines = (...spacing) => spacing.map((s) => ({ spacing: s, depth: 200 }));

test("#5432 the suggested cell is half the spacing, with the spacing to fall back on", () => {
  assert.deepEqual(suggest3d(lines(100, 100)), { core: 50, coarse: 100, depth: 200 });
  assert.deepEqual(suggest3d(lines(25)), { core: 12.5, coarse: 25, depth: 200 });
  assert.deepEqual(suggest3d(lines(5)), { core: 5, coarse: 5, depth: 200 }); // the smallest cell the run takes
  assert.deepEqual(suggest3d(lines(null)), { core: 25, coarse: 25, depth: 200 }); // no spacing known: as before
});

test("#5432 a survey with two spacings: half of the smaller", () => {
  assert.deepEqual(suggest3d(lines(100, 50)), { core: 25, coarse: 50, depth: 200 });
  assert.deepEqual(suggestArrayMesh({ dipoleM: 100 }), { core: 50, coarse: 100, depth: 300 });
});

const planner = (byCore, asked = []) => async (core) => { asked.push(core); const p = byCore[core]; return p.error ? { ok: false, error: p.error } : { ok: true, data: { ok: true, reasons: [], seconds: 60, peakRamBytes: 5e8, ...p } }; };
const cells = { core: 50, coarse: 100 };

test("#5432 half the spacing is used while it is under about 5 minutes and 2 GB", async () => {
  const asked = [];
  const r = await planDefaultCell(cells, planner({ 50: { seconds: 300, peakRamBytes: 2e9 } }, asked));
  assert.deepEqual([r.ok, r.data.core, r.data.fellBack, asked], [true, 50, undefined, [50]]);
});

test("#5432 too long, too much memory, refused or failed: the spacing, and the estimate says which cell was passed over", async () => {
  for (const half of [{ seconds: 301 }, { peakRamBytes: 2.1e9 }, { ok: false, reasons: ["no"] }, { error: "MemoryError" }]) {
    const r = await planDefaultCell(cells, planner({ 50: half, 100: { seconds: 40 } }));
    assert.deepEqual([r.data.core, r.data.fellBack, r.data.seconds], [100, 50, 40], JSON.stringify(half));
  }
});

test("#5432 nothing coarser to fall back on: one estimate; both failing: the error", async () => {
  const asked = [];
  const one = await planDefaultCell({ core: 80, coarse: 80 }, planner({ 80: { seconds: 900 } }, asked));
  assert.deepEqual([one.data.core, one.data.fellBack, asked], [80, undefined, [80]]);
  const none = await planDefaultCell(cells, planner({ 50: { error: "a" }, 100: { error: "b" } }));
  assert.deepEqual([none.ok, none.error], [false, "b"]);
});

test("#5432 a run above its target does not suggest the cell the fall-back just passed over", () => {
  const run = { phi_d: 170, target: 100, reachedTarget: false };
  assert.deepEqual(aboveTarget(run, 100), { m: 50 });
  assert.deepEqual(aboveTarget(run, 100, 50, 50), { m: null });
  assert.deepEqual(aboveTarget(run, 100, 50, undefined), { m: 50 });
});

test("#5432 the hint stops at half the spacing: at that cell or finer it names none and asks to check the readings", () => {
  const run = { phi_d: 170, target: 100, reachedTarget: false };
  assert.deepEqual(aboveTarget(run, 100, 50), { m: 50 });
  assert.deepEqual(aboveTarget(run, 75, 50), { m: 50 }); // not 37.5
  assert.deepEqual(aboveTarget(run, 200, 50), { m: 100 });
  assert.deepEqual(aboveTarget(run, 25, 12.5), { m: 12.5 });
  for (const core of [50, 40]) assert.deepEqual(aboveTarget(run, core, 50), { m: null, check: true });
  assert.equal(aboveTarget({ phi_d: 90, target: 100 }, 50, 50), null);
});

test("#5432 both 3D panels plan the default cell through the fall-back and pass the passed-over cell to the hint", () => {
  for (const file of ["Dcip3dPanel.jsx", "Dcip3dArrayPanel.jsx"]) {
    const s = readFileSync(new URL(`../src/components/${file}`, import.meta.url), "utf8");
    assert.match(s, /planDefaultCell\(o\.core === "" \? sug : /, file);
    assert.match(s, /plan\?\.suggested === sug\.core \? plan\.core : sug\.core/, file);
    assert.match(s, /placeholder=\{String\(cell\)\}/, file);
    assert.match(s, /aboveTargetHint\(result, req\.mesh\.core, sug\.core, fellBack\)/, file);
    assert.match(s, /fellBackNote\(plan\)/, file);
  }
});
