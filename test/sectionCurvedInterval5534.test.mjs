// TASKS.csv #5534 — a section interval follows its curved hole; a straight hole stays one line.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const { bentPoints } = await import("../src/lib/intervalPath.js");

const flat = (p) => [p.x, p.z];
const straight = Array.from({ length: 11 }, (_, i) => ({ md: i * 10, x: i * 6, y: 0, z: -i * 8 }));
const curved = Array.from({ length: 11 }, (_, i) => ({ md: i * 10, x: (i * i) / 2, y: 0, z: -i * 10 }));

test("a straight hole needs no points between", () => {
  assert.deepEqual(bentPoints(straight, 5, 95, flat, [3, -4, 57, -76]), []);
});

test("a curved hole gives the stations inside the interval only", () => {
  const got = bentPoints(curved, 20, 60, flat, [2, -20, 18, -60]);
  assert.deepEqual(got, curved.slice(3, 6).map(flat));
});

test("the section draws the interval through them", () => {
  assert.match(fs.readFileSync(new URL("../src/components/SectionWindow.jsx", import.meta.url), "utf8"), /bentPoints\(trace, row\.from, row\.to/);
});
