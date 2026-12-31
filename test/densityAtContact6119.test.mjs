// TASKS.csv #6119 (Codex, v0.2.49: metal, finding 1) — a sample across a contact, whose density changes at the contact, gave both sides the mean of the two densities: how a grade was typed moved metal from one domain to the other.
import test from "node:test";
import assert from "node:assert/strict";
import { compositeDownhole, computeBestIntercepts, makeRangeAverager } from "../src/lib/geochem.js";
import { densityLookup } from "../src/lib/densityWeight.js";

const row = (from, to, v) => ({ hole_id: "H", from, to, value: v, values: { Zn: v } }), near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-9, `${m || ""} ${a} != ${b}`);
const DENSITY = [row(0, 2, 2), row(2, 4, 4)], DOMAINS = [row(0, 2, "A"), row(2, 4, "B")];
const LAYOUTS = { "one 0-3 m assay": [row(0, 3, 10), row(3, 4, 2)], "divided at 2 m": [row(0, 2, 10), row(2, 3, 10), row(3, 4, 2)] };
const comp = (assays, density, more) => compositeDownhole(assays, "Zn", "%", { Zn: "%" }, { length: 2, minCoverage: 0.5, densityAt: densityLookup(density), ...more });

for (const [name, assays] of Object.entries(LAYOUTS)) test(`#6119 composites, ${name}: each side of the contact has its own density`, () => {
  // by hand, per m2: A 2 m x 2 t/m3 x 10 % = 0.4 t; B 1 m x 4 x 10 % + 1 m x 4 x 2 % = 0.48 t, 6 %
  const [a, b] = comp(assays, DENSITY, { domainRows: DOMAINS });
  near(a.meanDensity, 2); near(b.meanDensity, 4); near(a.avgGrade, 10); near(b.avgGrade, 6);
  // capped at 2 % in A and 10 % in B: 2 x 2 x 2 % = 0.08 t and still 0.48 t
  const cut = comp(assays, DENSITY, { domainRows: DOMAINS, capByDomain: { A: 2, B: 10 } }), t = cut.map((c) => (c.avgGrade * c.meanDensity * c.length) / 100);
  near(t[0], 0.08); near(t[1], 0.48);
});

test("#6119 a window that ends inside a sample takes the density of its part", () => {
  const avg = makeRangeAverager(LAYOUTS["one 0-3 m assay"], { Zn: "%" }, densityLookup(DENSITY));
  near(avg("H", 2, 4, "Zn", "%"), 6);
  near(avg("H", 0, 4, "Zn", "%"), (2 * 2 * 10 + 4 * 10 + 4 * 2) / 12);
});

test("#6119 an intercept's piece of a sample cut by a re-assay takes the density of its part", () => {
  // 0-3 m at 10 %, re-assayed 0-1 m at 4 % (averaged there: 7 %); densities 2 above 1 m and 4 below, the whole sample covered
  const [i] = computeBestIntercepts([row(0, 3, 10), row(0, 1, 4)], "Zn", "%", { Zn: "%" }, { cutoff: 1, densityAt: densityLookup([row(0, 1, 2), row(1, 3, 4)]) });
  near(i.avgGrade, (1 * 2 * 7 + 2 * 4 * 10) / (1 * 2 + 2 * 4)); // by hand: 1 m x 2 at 7 %, 2 m x 4 at 10 %
});

test("#6119 a short stick, a gap or one density for the sample: the whole sample's reading, as before (#5480)", () => {
  for (const [density, a, b] of [[[row(0.5, 0.6, 2.5)], 2.5, 2.5], [[row(0, 1.9, 2), row(2, 3, 4)], (1.9 * 2 + 4) / 2.9, (1.9 * 2 + 4) / 2.9], [[row(0, 3, 3)], 3, 3]]) {
    const c = comp([row(0, 3, 10)], density, { domainRows: [row(0, 2, "A"), row(2, 3, "B")] });
    near(c[0].meanDensity, a); near(c[1].meanDensity, b);
  }
});

test("#6119 density rows that overlap and still cover the sample: each part by the rows over it", () => {
  const c = comp([row(0, 4, 10)], [row(0, 3, 2), row(2, 4, 4)], { domainRows: DOMAINS });
  near(c[0].meanDensity, 2); near(c[1].meanDensity, (1 * 2 + 2 * 4) / 3);
});
