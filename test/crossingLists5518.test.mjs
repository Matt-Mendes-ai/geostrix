// TASKS.csv #5518 — pick lists and build notices show no volume for a solid whose surfaces cross.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const { solidCrosses } = await import("../src/lib/solidCrossing.js");

const F = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
const box = (x, y, z, a) => [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].flatMap((q) => [x + q[0] * a, y + q[1] * a, z + q[2] * a]);

test("two overlapping boxes in one solid cross; one box does not", async () => {
  assert.equal(await solidCrosses(box(0, 0, 0, 20), Uint32Array.from(F)), false);
  assert.equal(await solidCrosses([...box(0, 0, 0, 20), ...box(15, 5, 5, 10)], Uint32Array.from([...F, ...F.map((i) => i + 8)])), true);
});

test("the pick lists and notices ask", () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
  for (const p of ["GradeEstimationModal", "UndrilledZonesPane"]) assert.match(read(`../src/components/${p}.jsx`), /crossing\.has\(/);
  for (const p of ["DesignStringsPane", "DesignLinesPane"]) assert.match(read(`../src/components/${p}.jsx`), /solidCrosses\(/);
  assert.match(read("../src/modules/ViewerModule.jsx"), /solidCrosses\(w\.positions/);
});
