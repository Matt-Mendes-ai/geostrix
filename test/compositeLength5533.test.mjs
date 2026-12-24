// TASKS.csv #5533 — in a project imported in feet the commonest sample length (10 ft = 3.048 m) was offered as 3 m, and nearly every
// composite then mixed two samples. Made-up depths.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { commonestSampleLength, lengthText } from "../src/lib/sampleLength.js";

const FT = 0.3048;
const holes = (lengthsFt) => { let from = 0; return lengthsFt.map((l) => ({ from: from * FT, to: (from += l) * FT })); };

test("#5533 feet samples keep their length to the millimetre", () => {
  const u = commonestSampleLength(holes([10, 10, 5, 10, 10, 5, 10, 10, 10]));
  assert.equal(u.length, 3.048);
  assert.equal(u.n, 9);
  assert.equal(Math.round(u.share * 100), 78);
  assert.equal(commonestSampleLength(holes([5, 5, 5, 10])).length, 1.524);
});

test("#5533 metric lengths are as before, with the float noise of long holes grouped", () => {
  let from = 0;
  const rows = Array.from({ length: 40 }, () => ({ from: +from.toFixed(2), to: +(from += 1.1).toFixed(2) }));
  assert.equal(commonestSampleLength(rows).length, 1.1);
  assert.equal(commonestSampleLength(rows).share, 1);
  assert.equal(commonestSampleLength([{ from: 0, to: 1.04 }, { from: 2, to: 2.96 }]).length, 1); // logged lengths that jitter: still 1 m
});

test("#5533 a length that is a whole number of feet says so", () => {
  assert.equal(lengthText(3.048), "3.048 m (10 ft)");
  assert.equal(lengthText(1.524), "1.524 m (5 ft)");
  assert.equal(lengthText(3), "3 m");
  assert.equal(lengthText(1.5), "1.5 m");
  const modal = fs.readFileSync(new URL("../src/components/CompositingModal.jsx", import.meta.url), "utf8");
  assert.match(modal, /lengthText\(usual\.length\)/);
});
