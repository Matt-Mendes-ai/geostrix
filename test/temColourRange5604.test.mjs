// TASKS.csv #5604 — the TEM section: the colours ran from 0.01 to 10,000 mS/m because of layers far below the depth of investigation, and a 100 mS/m
// conductor in 2-5 mS/m ground was a faint band. The range comes from the layers above that depth. Made-up models.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { sectionColourRange } from "../src/lib/emSection.js";

// 21 stations, 10 layers of 10 m (the last one open): 5 mS/m cover, 100 mS/m from 30 to 50 m, 2 mS/m below; seen to 80 m
const thick = Array(9).fill(10), model = [5, 5, 5, 100, 100, 2, 2, 2, 2, 2];
const result = (deep = {}) => ({ thick, condMs: Array.from({ length: 21 }, (_, j) => model.map((v, i) => (i === 9 && deep[j]) || v)), doi: Array(21).fill(80) });
const js = Array.from({ length: 21 }, (_, j) => j);

test("values below the depth of investigation do not set the scale; they are drawn at its ends, and it says so", () => {
  const wild = sectionColourRange(result({ 3: 5648, 9: 4093, 12: 0.012 }), js);
  assert.deepEqual([wild.lo, wild.hi].map((v) => Math.round(10 ** v)), [2, 100]);
  assert.deepEqual([wild.below, wild.above], [true, true]);
  const calm = sectionColourRange(result(), js);
  assert.deepEqual([calm.lo, calm.hi, calm.below, calm.above], [wild.lo, wild.hi, false, false]);
});

test("a lone wild value above it does not set the scale either", () => {
  const r = result(); r.condMs[5] = [...model]; r.condMs[5][1] = 90000;
  const c = sectionColourRange(r, js);
  assert.equal(Math.round(10 ** c.hi), 100); assert.equal(c.above, true);
});

test("no depth of investigation, a missing model, one value, nothing", () => {
  assert.equal(Math.round(10 ** sectionColourRange({ ...result({ 3: 5648 }), doi: Array(21).fill(null) }, js).lo), 2);
  assert.ok(sectionColourRange({ ...result(), condMs: result().condMs.map((m, j) => (j === 4 ? null : m)) }, js));
  const one = sectionColourRange({ thick: [], condMs: [[7]], doi: [50] }, [0]);
  assert.ok(one.hi > one.lo);
  const none = sectionColourRange({ thick: [], condMs: [null], doi: [null] }, [0]);
  assert.ok(none.hi > none.lo);
});

test("#5627: an FDEM section takes the same range, each sounding at its own layer depths", () => {
  // sounding 0 sees its three thin layers; sounding 1's layers are 10 times thicker, and only its first is above 12 m
  const r = { thick: [2, 2], thickBy: [[2, 2], [20, 20]], condMs: [[10, 20, 30], [15, 3000, 0.01], null], doi: [12, 12, null] };
  const c = sectionColourRange(r, [0, 1, 2]);
  assert.deepEqual([Math.round(10 ** c.lo), Math.round(10 ** c.hi), c.below, c.above], [10, 30, true, true]);
  const src = fs.readFileSync(new URL("../src/components/FdemPane.jsx", import.meta.url), "utf8");
  assert.match(src, /sectionColourRange\(result, result\.condMs\.map/);
  assert.match(src, /\(range\.below \? "≤ " : ""\)/);
});
