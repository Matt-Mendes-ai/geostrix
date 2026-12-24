// TASKS.csv #5521 — the grade shell's cells from the body's thickness: a thin dipping lens and a flat sheet get cells that fit them, a thick body
// keeps the drill spacing's. Made-up bodies and grades.
import test from "node:test";
import assert from "node:assert/strict";
import { thinBodyCells, runThickness, THIN_MAX_BLOCKS } from "../src/lib/viewer/thinBodyCells.js";
import { autoGradeShell, shellBlocks } from "../src/lib/auto/autoGradeShell.js";
import { shellMisses, shellResult } from "../src/lib/paneSteps.js";
import { gradeShellOf, ownShellFor } from "../src/lib/estimatePlane.js";
import { GRADE } from "../src/modules/viewer/guided/guidedTools.js";

const rad = Math.PI / 180;
// vertical holes on a grid, 2 m samples; inside(x, y, z) -> a grade or null (background)
function drill({ nx, ny, step, depth, inside, bg = 0.02 }) {
  const collars = [], samples = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const hole_id = `DH-${i}-${j}`, x = i * step, y = j * step;
    collars.push({ hole_id, x, y, z: 0, length: depth });
    for (let d = 0; d < depth; d += 2) { const z = -(d + 1), g = inside(x, y, z); samples.push({ hole_id, x, y, z, from: d, to: d + 2, value: g ?? bg * (1 + ((i * 7 + j * 3 + d) % 5) / 10) }); }
  }
  return { collars, samples };
}
const dipping = (dip, t, zc) => (x, y, z) => (Math.abs((z - zc + Math.tan(dip * rad) * (x - 125)) * Math.cos(dip * rad)) <= t / 2 ? 3 + ((x + y) % 7) / 10 : null);
const LENS = drill({ nx: 6, ny: 6, step: 50, depth: 260, inside: dipping(35, 8, -130) });
const SHEET = drill({ nx: 7, ny: 7, step: 50, depth: 30, inside: (x, y, z) => (z < -12 && z > -20 ? 1 : null) });
const THICK = drill({ nx: 7, ny: 7, step: 50, depth: 240, inside: (x, y, z) => ((x - 150) ** 2 + (y - 150) ** 2 < 110 ** 2 && !((-z) % 22 < 2) ? 1 : null) }); // with low samples in it

test("a run's thickness is across the plane, and low samples in a good interval do not split it", () => {
  const r = runThickness(LENS.samples, 1, { x: Math.sin(35 * rad), y: 0, z: Math.cos(35 * rad) });
  assert.ok(r.length > 20 && r.every((q) => q.thickM > 4 && q.thickM < 11), JSON.stringify(r.slice(0, 3)));
  const one = runThickness(Array.from({ length: 20 }, (_, i) => ({ hole_id: "DH-1", x: 0, y: 0, z: -i, from: i, to: i + 1, value: i === 9 ? 0 : 1 })), 0.5);
  assert.deepEqual(one.map((q) => q.thickM), [20]);
});

test("a thin dipping lens: cells no thicker than about half of it, both ways", () => {
  const r = thinBodyCells(LENS.samples, 1, { cellM: 25, spacingM: 50, searchM: 150 });
  assert.ok(r, JSON.stringify(r));
  assert.ok(r.cell <= 8 && r.cellHeight <= 6, JSON.stringify(r));
});

test("a flat sheet: thin cells, wide as they were", () => {
  const r = thinBodyCells(SHEET.samples, 0.5, { cellM: 25, spacingM: 50, searchM: 150 });
  assert.ok(r && r.cell === 25 && r.cellHeight <= 4, JSON.stringify(r));
});

test("a thick body keeps its cells", () => {
  assert.equal(thinBodyCells(THICK.samples, 0.5, { cellM: 25, spacingM: 50, searchM: 150 }), null);
  assert.equal(thinBodyCells(THICK.samples, 0.5, { cellM: 50, spacingM: 50, searchM: 200 }), null);
});

test("two areas that dip apart are each measured across their own plane", () => {
  const far = SHEET.samples.map((s) => ({ ...s, hole_id: `F${s.hole_id}`, x: s.x + 5000 }));
  const r = thinBodyCells([...SHEET.samples, ...far], 0.5, { cellM: 25, spacingM: 50, searchM: 150, groups: [SHEET.samples, far] });
  assert.ok(r && r.cell === 25 && r.cellHeight <= 4, JSON.stringify(r));
});

test("over the block count the cells grow together until they fit", () => {
  const blocksOf = (c, h) => shellBlocks(LENS.samples, 1, { cell: c, height: h, search: 150 }).blocks;
  const free = thinBodyCells(LENS.samples, 1, { cellM: 25, spacingM: 50, searchM: 150 }), r = thinBodyCells(LENS.samples, 1, { cellM: 25, spacingM: 50, searchM: 150, blocksOf, maxBlocks: 60000 });
  assert.ok(r.fitted && r.cell > free.cell && r.cellHeight > free.cellHeight && blocksOf(r.cell, r.cellHeight) <= 60000, JSON.stringify([free, r]));
});

test("the guided Grade model: the lens and the sheet get those cells, the thick body and a trend do not", () => {
  const lens = autoGradeShell({ ...LENS, unit: "%" });
  assert.ok(lens.ok && lens.values.cellSize < 12 && lens.values.cellHeight < 10 && lens.values.blocks <= THIN_MAX_BLOCKS, JSON.stringify(lens.values));
  assert.match(lens.reasons.find((r) => r.field === "cellSize").text, /about [\d.]+ m thick/);
  const sheet = autoGradeShell({ ...SHEET, unit: "%" });
  assert.ok(sheet.values.cellHeight <= 4, JSON.stringify(sheet.values));
  const thick = autoGradeShell({ ...THICK, unit: "%" });
  assert.equal(thick.values.cellHeight, undefined);
  assert.equal(thick.values.cellSize, 25);
  assert.equal(autoGradeShell({ ...LENS, unit: "%", trend: true }).values.cellHeight, undefined);
});

const shell = (id, inside, above, extra = {}) => ({ id, name: id, params: { tool: "numeric grade shell", element: "Zn", cutoff: 2, compositesInShell: { inside, above }, ...extra } });
test("a shell holding under half of its composites gives no volume on the card", () => {
  assert.equal(shellMisses(shell("a", 25, 135)), true);
  assert.equal(shellMisses(shell("a", 105, 135)), false);
  assert.equal(shellMisses({ params: {} }), false);
  const text = GRADE.result([shell("a", 25, 135, { volumeM3: 131000 })], {}, {}).join(" ");
  assert.match(text, /25 of 135 composites: no volume/);
  assert.doesNotMatch(text, /131/);
  assert.match(GRADE.result([shell("a", 105, 135, { volumeM3: 131000 })], {}, {}).join(" "), /131,000/);
  assert.deepEqual(shellResult(shell("a", 25, 135, { thinCells: { cell: 10, cellHeight: 7 } }), null).finer, { cell: 10, cellHeight: 7 });
});

// a closed box of side s, in world coordinates
const box = (s) => { const v = []; for (const z of [0, s]) for (const y of [0, s]) for (const x of [0, s]) v.push(x, y, z); return { positions: Float64Array.from(v), indices: Uint32Array.from([0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5]) }; };
test("an estimate is not restricted by default to a shell with over 20 % of artificial wall (#5597), or to one that misses its composites", () => {
  const good = { ...shell("good", 90, 100), ...box(50) }, wall = { ...shell("wall", 90, 100, { wallShare: 0.1, wallAreaShare: 0.21 }), ...box(100) }, miss = { ...shell("miss", 16, 215), ...box(100) };
  assert.equal(gradeShellOf([good], "Zn").notByDefault, undefined);
  assert.equal(gradeShellOf([{ ...shell("some", 90, 100, { wallShare: 0.2 }), ...box(100) }], "Zn").notByDefault, undefined, "20 % itself is let through, as its volume is shown");
  assert.equal(gradeShellOf([wall], "Zn").wallShare, 0.21);
  for (const [bad, why] of [[wall, "wall"], [miss, "misses"]]) {
    const g = gradeShellOf([bad], "Zn");
    assert.equal(g.id, bad.id); // still offered
    assert.equal(g.notByDefault, why);
    assert.equal(ownShellFor([bad], "Zn", { auto: true, primaryId: "x" }), null);
    assert.equal(gradeShellOf([bad, good], "Zn").id, "good");
    assert.equal(gradeShellOf([good, bad], "Zn").id, "good");
  }
});
