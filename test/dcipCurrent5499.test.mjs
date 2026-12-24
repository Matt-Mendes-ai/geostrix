// TASKS.csv #5499 — the current's unit in a line file with no apparent resistivity: read from the column's own name or the header block,
// never guessed from the size of the numbers. Made-up readings: Wenner a = 10 m, Vp = I in mV per mA, so 62.83 ohm.m.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseDcipWhitespaceText, joinCurrentNeeds, guessDcipColumns, parseDcipRows } from "../src/lib/dcip.js";
import { mergeSavedLine } from "../src/lib/dcipBind.js";

const RHO = 2 * Math.PI * 10; // with I in mA
const near = (v, w) => assert.ok(Math.abs(v - w) < w * 1e-9, `${v} is not ${w}`);
// A B M N = 0 30 10 20; one row per current, Vp (mV) equal to the number written
const file = (meta, column, currents = [10, 10, 10], sep = " ") =>
  [meta, ["A", "B", "M", "N", "Vp", column].join(sep), ...currents.map((i) => [0, 30, 10, 20, i, i].join(sep))].filter((l) => l !== "").join("\n") + "\n";
const rhos = (t) => t.rows.map((r) => Number(r.RHO));
const all = (text, want, opts) => {
  const t = parseDcipWhitespaceText(text, opts);
  assert.equal(t.needsCurrentUnit, undefined, `asked for ${JSON.stringify(text.split("\n")[0])}`);
  assert.ok(t.rows.length);
  for (const v of rhos(t)) near(v, want);
  return t;
};

test("#5499 a unit in the column's name is the unit", () => {
  for (const c of ["I(mA)", "I[mA]", "I_mA", "i_ma", "Current(mA)", "CURRENT_MA", "Current_(mA)", "I(milliamps)"]) assert.equal(all(file("", c), RHO).currentUnit, "mA", c);
  for (const c of ["I(A)", "Current(A)", "I_A", "current[amps]"]) assert.equal(all(file("", c), RHO / 1000).currentUnit, "A", c);
  for (const c of ["Current (mA)", "I (mA)", "Current [mA]"]) assert.equal(all(file("", c, [10, 20, 30], "\t"), RHO).currentUnit, "mA", c);
});

test("#5499 a unit in the header block is the unit, however it is written", () => {
  for (const meta of ["Current (mA)", "CURRENT (MA)", "current in mA", "Current [mA]", "I (mA)", "I (in mA)", "i (mA)", "Vp (mV), current mA", "Tx current: milliamps", "Current in milliamperes", "I units: mA", "Current = mA"]) {
    const t = all(file(meta, "Current"), RHO);
    assert.equal(t.currentUnit, "mA", meta);
    assert.match(t.note, /I \(mA\)/);
  }
  for (const meta of ["I (A)", "Current [A]", "current in amps", "I in A.", "Tx current: amperes"]) assert.equal(all(file(meta, "I"), RHO / 1000).currentUnit, "A", meta);
  assert.equal(all(file("I (A)", "I(mA)"), RHO).currentUnit, "mA"); // the column's own name is the nearer statement
});

test("#5499 nothing declared: no guess, whatever the size; the file is read once the unit is given", () => {
  for (const currents of [[10, 10, 10], [20, 20, 20], [30, 30, 30], [10, 30, 30], [10, 10, 30], [2.5]]) {
    const text = file("LINE: 1", "I", currents);
    const t = parseDcipWhitespaceText(text);
    assert.ok(t.needsCurrentUnit, String(currents));
    assert.ok(!t.headers.includes("RHO") && t.rows.every((r) => r.RHO === undefined));
    near(t.needsCurrentUnit.lo, RHO / 1000); // with the current in A
    near(t.needsCurrentUnit.hi, RHO / 1000);
    assert.equal(t.needsCurrentUnit.median, [...currents].sort((a, b) => a - b)[currents.length >> 1]);
    all(text, RHO, { currentUnit: "mA" }); // 10, 20 and 30 mA rows alike
    all(text, RHO / 1000, { currentUnit: "A" });
  }
  assert.ok(parseDcipWhitespaceText(file("I (A) or I (mA)", "I")).needsCurrentUnit); // the block says both
  assert.ok(parseDcipWhitespaceText(file("current in a dipole", "I")).needsCurrentUnit); // the article, not amperes
  all(file("I (A)", "I"), RHO / 1000, { currentUnit: "mA" }); // a declared unit always wins
});

test("#5499 a file with its own resistivity asks nothing and keeps its values", () => {
  const t = parseDcipWhitespaceText("A B M N Vp I RHO\n0 30 10 20 10 500 123.4\n");
  assert.equal(t.needsCurrentUnit, undefined);
  assert.equal(t.currentUnit, undefined);
  assert.equal(parseDcipRows(t.rows, guessDcipColumns(t.headers)).rho[0], 123.4);
});

test("#5499 one question for the whole import, with the resistivity range each answer gives", () => {
  const needOf = (text) => parseDcipWhitespaceText(text).needsCurrentUnit;
  const a = needOf("A B M N Vp I\n0 30 10 20 20 10\n0 30 10 20 40 10\n0 30 10 20 30 10\n");
  near(a.lo, (2 * RHO) / 1000);
  near(a.hi, (4 * RHO) / 1000);
  const all = joinCurrentNeeds([a, needOf(file("", "I", [300]))]);
  assert.equal(all.iLo, 10);
  assert.equal(all.iHi, 300);
  near(all.lo, RHO / 1000);
  near(all.hi, (4 * RHO) / 1000);
});

test("#5499 the pane asks once per import, A first, and says the answer", () => {
  const src = fs.readFileSync(new URL("../src/components/DcipPanel.jsx", import.meta.url), "utf8");
  assert.match(src, /const unit = needs\.length \? await askCurrentUnit\(needs\) : null;/);
  assert.match(src, /if \(needs\.length && !unit\) return;/); // no answer, nothing imported
  assert.match(src, /\{ value: "A", label: `A: [^`]*` \}, \{ value: "mA"/);
  assert.equal(src.match(/askCurrentUnit\(/g).length, 2); // one file, and one import of several
  assert.equal(src.match(/computedRhoNote\((currentUnit|unit)\)/g).length, 3); // one line, several in one file, several files
});

test("#5499 readings that replace a line's do not keep the old current unit", () => {
  const old = { id: "a", readings: [[0, 30, 10, 20]], rho: [1], ip: null, currentUnit: "mA" };
  assert.equal(mergeSavedLine(old, { readings: [[0, 30, 10, 20]], rho: [2], ip: null }).currentUnit, undefined);
  assert.equal(mergeSavedLine(old, { line: {} }).currentUnit, "mA");
});
