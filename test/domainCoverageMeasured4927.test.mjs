// TASKS.csv #4927 (audit 28, GS-279) — the Domains panel's first ticks are judged on the samples holding more than half of the MEASURED
// elements: two empty calculated columns beside Cu and Zn made "more than half" three of four, no sample qualified, and nothing was
// ticked. Calculated columns cannot change the measured default set; ticking one by hand still works. Synthetic samples.
import test from "node:test";
import assert from "node:assert/strict";
import { elementCoverage, defaultDomainElements } from "../src/lib/geochemDomains.js";

const units = { Cu: "ppm", Zn: "ppm", Pb: "ppm", CuEq: "ppm", K2O_Na2O: "%" };
const cu = { symbol: "Cu", unit: "ppm" }, zn = { symbol: "Zn", unit: "ppm" }, pb = { symbol: "Pb", unit: "ppm" };
const cuEq = { symbol: "CuEq", unit: "ppm", calculated: true }, alk = { symbol: "K2O_Na2O", unit: "%", calculated: true };
const samples = Array.from({ length: 30 }, (_, i) => ({ values: { Cu: 10 + i, Zn: 50 + 2 * i } }));

test("empty calculated columns do not empty the coverage base or the default ticks", () => {
  const cov = elementCoverage(samples, [cu, zn, cuEq, alk], units);
  assert.equal(cov.base, 30);
  assert.equal(cov.setAside, 0);
  assert.deepEqual(defaultDomainElements(samples, [cu, zn, cuEq, alk], units, cov.symbols), ["Cu", "Zn"]);
});

test("calculated columns, empty or full, leave the measured default set as it is without them", () => {
  const plain = defaultDomainElements(samples, [cu, zn], units);
  const full = samples.map((s, i) => ({ values: { ...s.values, CuEq: 20 + i, K2O_Na2O: 3 } }));
  assert.deepEqual(defaultDomainElements(samples, [cu, zn, cuEq, alk], units), plain);
  assert.deepEqual(defaultDomainElements(full, [cu, zn, cuEq, alk], units), plain);
});

test("samples short of measured elements are still set aside", () => {
  const sparse = [...samples.map((s, i) => ({ values: { ...s.values, Pb: 5 + i } })), ...Array.from({ length: 5 }, () => ({ values: { Cu: 7, CuEq: 9, K2O_Na2O: 2 } }))];
  const cov = elementCoverage(sparse, [cu, zn, pb, cuEq, alk], units);
  assert.equal(cov.base, 30);
  assert.equal(cov.setAside, 5);
  assert.deepEqual(defaultDomainElements(sparse, [cu, zn, pb, cuEq, alk], units, cov.symbols), ["Cu", "Zn", "Pb"]);
});

test("a calculated column with values still shows as covered, so it can be ticked by hand", () => {
  const full = samples.map((s, i) => ({ values: { ...s.values, CuEq: 20 + i } }));
  assert.ok(elementCoverage(full, [cu, zn, cuEq], units).symbols.includes("CuEq"));
});

test("a project of calculated columns only is judged on them", () => {
  const calc = samples.map((s, i) => ({ values: { CuEq: 20 + i, K2O_Na2O: 1 + i / 10 } }));
  assert.equal(elementCoverage(calc, [cuEq, alk], units).base, 30);
});
