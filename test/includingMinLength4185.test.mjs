// TASKS.csv #4185 — Best intercepts' "Including" obeyed the parent's Min length: with Min length 20 m (a bulk low-grade report) every high-grade core shorter than 20 m vanished from the
// Including column ('—'), though a bulk intercept is reported "X m @ a, including y m @ b" with y far shorter than the bulk minimum. The including run now has no minimum length (it keeps
// the dilution rule). SYNTHETIC rows.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { computeBestIntercepts, attachIncluding } from "../src/lib/geochem.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
// a bulk low-grade hole: 44 m at about 0.7, with a 17 m core at 1.2 (samples of 1 m)
const assays = Array.from({ length: 44 }, (_, i) => ({ hole_id: "H1", from: 24 + i, to: 25 + i, values: { Cu: i >= 18 && i < 35 ? 1.2 : 0.55 } }));
const units = { Cu: "ppm" };

test("with a 20 m minimum the bulk intercept stands and its 17 m high-grade core is still listed beneath it", () => {
  const parents = computeBestIntercepts(assays, "Cu", "ppm", units, { cutoff: 0.3, maxInternalDilution: 10, minLength: 20 });
  assert.equal(parents.length, 1); assert.ok(parents[0].length >= 43);
  // what the old code did: the same minimum for the high run
  const old = attachIncluding(parents, computeBestIntercepts(assays, "Cu", "ppm", units, { cutoff: 1, maxInternalDilution: 10, minLength: 20 }));
  assert.equal(old[0].including, undefined, "the 17 m core is under the 20 m minimum: it vanished");
  // now: no minimum on the including run
  const now = attachIncluding(parents, computeBestIntercepts(assays, "Cu", "ppm", units, { cutoff: 1, maxInternalDilution: 10, minLength: 0 }));
  assert.equal(now[0].including.length, 1);
  assert.ok(Math.abs(now[0].including[0].length - 17) < 1e-9 && Math.abs(now[0].including[0].avgGrade - 1.2) < 1e-9);
  assert.equal(now[0].including[0].from, 42); assert.equal(now[0].including[0].to, 59);
});

test("the including run keeps the dilution rule: two cores 12 m apart are one line at a 10 m dilution only when the gap allows it", () => {
  const rows = Array.from({ length: 44 }, (_, i) => ({ hole_id: "H1", from: i, to: i + 1, values: { Cu: i < 5 || (i >= 17 && i < 22) ? 2 : 0.55 } }));
  const parents = computeBestIntercepts(rows, "Cu", "ppm", units, { cutoff: 0.3, maxInternalDilution: 10, minLength: 20 });
  const joined = attachIncluding(parents, computeBestIntercepts(rows, "Cu", "ppm", units, { cutoff: 1, maxInternalDilution: 13, minLength: 0 }));
  assert.equal(joined[0].including.length, 1, "a 12 m gap is bridged at a 13 m dilution");
  const split = attachIncluding(parents, computeBestIntercepts(rows, "Cu", "ppm", units, { cutoff: 1, maxInternalDilution: 10, minLength: 0 }));
  assert.equal(split[0].including.length, 2, "and left as two cores at 10 m");
});

test("wired: the Including call passes minLength 0 (not the parent's), the tooltip and the export line say so, and every language has the tooltip", () => {
  const b = read("../src/components/BestIntercepts.jsx");
  assert.match(b, /attachIncluding\(rows, computeBestIntercepts\(A, S, unit, U, \{ cutoff: incC, maxInternalDilution, minLength: 0, densityAt \}\)\)/);
  assert.match(b, /No minimum length\.\"\)/);
  assert.match(b, /same dilution rule, no minimum length, attached to the containing intercept/);
  assert.match(b, /computeBestIntercepts\(A, S, unit, U, \{ cutoff, maxInternalDilution, minLength, densityAt, topCut: topCutStored \}\)/, "the parent intercepts still use the Min length");
  const key = "'Including' sub-intercepts at this higher cut-off, inside their intercept (42 m @ 1.2, including 6 m @ 5.1). No minimum length.";
  for (const l of ["es", "pt", "fr", "ar"]) { const d = JSON.parse(read(`../src/locales/${l}.json`)); assert.ok(d[key], l); assert.equal(d[key.replace(" No minimum length.", "")], undefined, `${l}: the old key is gone`); }
});
