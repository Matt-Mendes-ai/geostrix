// TASKS.csv #6137 — a composite's mean lies within the samples it is made of, so samples of one grade (after a top cut) give that grade exactly; the density too
import test from "node:test";
import assert from "node:assert/strict";
import { compositeDownhole } from "../src/lib/geochem.js";
import { densityLookup } from "../src/lib/densityWeight.js";

const hole = (seed, val) => {
  let s = seed, d = 0; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, rows = [];
  for (let i = 0; i < 12; i++) { const l = +(0.3 + r() * 1.4).toFixed(1); rows.push({ hole_id: "A", from: +d.toFixed(2), to: +(d + l).toFixed(2), v: val(i, r) }); d += l; }
  return rows;
};
const assays = (rows) => rows.map(({ v, ...x }) => ({ ...x, values: { Zn: v } }));
const comp = (rows, o = {}) => compositeDownhole(assays(rows), "Zn", "%", { Zn: "%" }, { length: 2, minCoverage: 0.5, ...o });

test("one grade in, the same grade out: by length, by length and density, and at a top cut", () => {
  for (let n = 1; n <= 200; n++) {
    const c = +(0.05 + n * 0.097).toFixed(1 + (n % 3)), rho = +(2.5 + (n % 17) / 10).toFixed(2), rows = hole(n * 7 + 1, () => c), density = densityLookup(rows.map(({ v, ...x }) => ({ ...x, value: rho })));
    for (const q of comp(rows)) assert.equal(q.avgGrade, c);
    for (const q of comp(rows, { densityAt: density })) { assert.equal(q.avgGrade, c); assert.equal(q.meanDensity, rho); }
    for (const q of comp(hole(n * 7 + 1, (i, r) => c + r() * 9), { capValue: c })) assert.equal(q.avgGrade, c, "every sample is over the cut");
  }
});

test("a mixture keeps its mean, and a metre counted as zero still lowers it", () => {
  assert.equal(comp([{ hole_id: "A", from: 0, to: 1, v: 5 }, { hole_id: "A", from: 1, to: 2, v: 0 }])[0].avgGrade, 2.5);
  assert.equal(comp([{ hole_id: "A", from: 0, to: 0.5, v: 1 }, { hole_id: "A", from: 0.5, to: 2, v: 3 }])[0].avgGrade, 2.5);
});
