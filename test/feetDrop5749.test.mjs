// TASKS.csv #5749 — several files dropped together go in without a dialog when every column is certain. A log whose depths are plainly in feet (the deepest of each
// hole about 3.28 times the hole's length) and whose header names no unit went in so too, as metres. It opens the dialog now, which says why. SYNTHETIC holes.
import test from "node:test";
import assert from "node:assert/strict";
import { drop } from "./helpers/importPipeline.mjs";

const collars = [1, 2, 3].map((n) => ({ hole_id: `DH-23-00${n}`, x: 500000 + n * 50, y: 6200000, z: 1000, length: 100, azimuth: 0, dip: -60 }));
const log = (scale, from = "from", to = "to") => [`hole_id,${from},${to},lith`, ...collars.flatMap((c) => [0, 25, 50, 75].map((d) => `${c.hole_id},${(d * scale).toFixed(2)},${((d + 25) * scale).toFixed(2)},AND`))].join("\n");
const over = (S) => S.asked.length > 0 || (S.layers.litho || []).length > 0;
const deepest = (S) => Math.max(...S.layers.litho.map((r) => r.to));

test("#5749 a dropped log whose depths look like feet opens the dialog, with the reason", async () => {
  const S = await drop({ "litho.csv": log(3.28084) }, { collars }, over);
  assert.equal(S.asked.length, 1); assert.equal(S.asked[0].target, "litho");
  assert.equal(S.asked[0].depthUnitHint?.kind, "feet"); assert.equal(S.asked[0].depthUnitHint.holes, 3);
  assert.equal((S.layers.litho || []).length, 0, "nothing went in yet");
});

test("#5749 metres, and feet the header states, still go in without a dialog", async () => {
  let S = await drop({ "litho.csv": log(1) }, { collars }, over);
  assert.equal(S.asked.length, 0); assert.equal(deepest(S), 100);
  S = await drop({ "litho.csv": log(3.28084, "from_ft", "to_ft") }, { collars }, over);
  assert.equal(S.asked.length, 0); assert.ok(Math.abs(deepest(S) - 100) < 0.01);
});
