// TASKS.csv #5114 — a dip of 90 typed in the Stope outlines pane was refused (and the diluted-intercepts table said no dip was typed)
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { stopeDipState } from "../src/lib/stopeDip.js";
import { stopeOutlines } from "../src/lib/stopeOutlines.js";

test("both or neither; 90 is a vertical body, 0 and over 90 are out of range", () => {
  assert.deepEqual(stopeDipState(null, null), { typed: false, bad: false });
  assert.deepEqual(stopeDipState(60, 90), { typed: true, bad: false });
  assert.deepEqual(stopeDipState(90, 90), { typed: true, bad: false });
  for (const [d, a] of [[60, null], [null, 90], [0, 90], [91, 90], [60, 361], [60, -1]]) assert.equal(stopeDipState(d, a).bad, true, `${d}, ${a}`);
});

test("the engine takes a dip of 90 as vertical columns", () => {
  const cells = []; for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) cells.push({ x: x * 5 + 2.5, y: 2.5, z: z * 5 + 2.5, dx: 5, dy: 5, dz: 5, value: 5 });
  const model = { cells, params: {}, property: "Au", name: "m" };
  const run = (o) => stopeOutlines(model, { cutoff: 1, levelH: 5, density: 2, ...o });
  const a = run({}), b = run({ dipDeg: 90, dipDirDeg: 90 });
  assert.equal(b.dip, null);
  assert.equal(b.totals.stopes, a.totals.stopes); assert.equal(b.totals.tonnes, a.totals.tonnes);
});

test("the pane uses it, and its dip box allows 90", () => {
  const c = fs.readFileSync("src/components/StopesPane.jsx", "utf8");
  assert.match(c, /const \{ typed: dipTyped, bad: dipBad \} = stopeDipState\(v\("dip"\), v\("dipDir"\)\);/);
  assert.match(c, /field\("dip", tr\("Dip of the body \(°\)"\), \{ max: 90,/);
});
