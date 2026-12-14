// TASKS.csv #4945 — tying a local-grid TEM file to the map moves its transmitter loop with its receivers. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { tieTemToMap } from "../src/lib/temGridTie.js";
import { fileSystemGuess } from "../src/lib/temInvert.js";

const file = () => ({ n: 1, x: Float64Array.of(50), y: Float64Array.of(50), components: {}, header: {}, loop: [{ x: 0, y: 0, z: 10 }, { x: 100, y: 0, z: 10 }, { x: 100, y: 100, z: 10 }, { x: 0, y: 100, z: 10 }] });
const offset = (d) => { const c = fileSystemGuess(d).centre; return Math.hypot(d.x[0] - c.x, d.y[0] - c.y); };
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);

test("#4945 a translation keeps the receiver at the loop's centre", () => {
  const d = file();
  tieTemToMap(d, "0 0 500000 6000000\n100 0 500100 6000000");
  near(offset(d), 0, 1e-4);
  near(d.loop[0].x, 500000, 1e-4); near(d.loop[0].y, 6000000, 1e-4);
  assert.equal(d.loop[0].z, 10);
});
test("#4945 rotation and scale apply to the loop too: its radius is in map metres", () => {
  const d = file(), r0 = fileSystemGuess(d).loopR;
  tieTemToMap(d, "0 0 1000 2000\n100 0 1000 2200"); // turned 90 degrees, twice the size
  near(offset(d), 0, 1e-4);
  near(fileSystemGuess(d).loopR, 2 * r0, 1e-4);
});
test("#4945 a second tie starts from the file's own loop", () => {
  const d = file();
  tieTemToMap(d, "0 0 1000 2000\n100 0 1200 2000");
  tieTemToMap(d, "0 0 500000 6000000\n100 0 500100 6000000");
  near(d.loop[2].x, 500100, 1e-4); near(d.loop[2].y, 6000100, 1e-4);
  near(offset(d), 0, 1e-4);
});
