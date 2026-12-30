// TASKS.csv #6083 — the mark on a saved magnetic model whose own cells and stations show sensors inside its rock. Made-up models.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { f32ToB64 } from "../src/lib/base64.js";
import { sensorsInRock } from "../src/lib/sensorsInRock.js";

const X = 500000, Y = 6200000;
// 4 x 4 columns of 20 m cells, 3 high (top at 960), the ones with x >= 40 one cell higher (980)
const cells = [];
for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < (i > 1 ? 4 : 3); k++) cells.push({ x: X + 10 + 20 * i, y: Y + 10 + 20 * j, z: 910 + 20 * k, dx: 20, dy: 20, dz: 20, value: 0.01, support: 1 });
const at = (pts, more = {}) => ({ source: "simpeg", method: "mag", cells, ...more, stationData: { base: [X + 5, Y + 5], x: f32ToB64(pts.map((p) => p[0] - 5)), y: f32ToB64(pts.map((p) => p[1] - 5)), z: f32ToB64(pts.map((p) => p[2])) } });

test("one sensor inside is enough; none inside, no mark", () => {
  assert.equal(sensorsInRock(at([[10, 10, 962], [50, 10, 982]])), false);
  assert.equal(sensorsInRock(at([[10, 10, 962], [50, 10, 975]])), true);
  assert.equal(sensorsInRock(at([[50, 10, 940]])), true, "on the face between two stacked cells");
  assert.equal(sensorsInRock(at([[60, 40, 970]])), true, "on the edge of four columns");
});
test("only what is proven: a sensor on a cell's top, beside a wall, or off the model is not in rock", () => {
  assert.equal(sensorsInRock(at([[10, 10, 960], [50, 50, 980]])), false);
  assert.equal(sensorsInRock(at([[50, 50, 979.99]])), false, "within the centimetre the cells are kept to");
  assert.equal(sensorsInRock(at([[40, 30, 970]])), false, "at the side of the higher columns");
  assert.equal(sensorsInRock(at([[500, 500, 950], [-300, 10, 950]])), false);
});
test("no claim: gravity, a file's model, one without its stations, a turned one, one with cut cells", () => {
  const inside = [[50, 10, 975]];
  for (const more of [{ method: "grav" }, { source: "ubc" }, { turnedDeg: 12 }, { cutCells: 3 }]) assert.equal(sensorsInRock(at(inside, more)), false, JSON.stringify(more));
  assert.equal(sensorsInRock({ source: "simpeg", method: "mag", cells }), false);
  assert.equal(sensorsInRock({ source: "simpeg", method: "mag", cells, stationData: { observed: "" } }), false);
  assert.equal(sensorsInRock(null), false);
});
test("read again when the cells are others; the model is not touched", () => {
  const m = at([[50, 10, 975]]), before = JSON.stringify(m);
  assert.equal(sensorsInRock(m), true);
  assert.equal(sensorsInRock({ ...m, cells: cells.filter((c) => c.z < 960) }), false);
  assert.equal(sensorsInRock(m), true);
  assert.equal(JSON.stringify(m), before);
});
test("cells of several sizes, and a large survey in little time", () => {
  const big = [...cells, { x: X + 120, y: Y + 40, z: 940, dx: 80, dy: 80, dz: 80, value: 0, support: 1 }];
  assert.equal(sensorsInRock({ ...at([[100, 10, 975]]), cells: big }), true);
  const many = []; for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) for (let k = 0; k < 10; k++) many.push({ x: X + 10 + 20 * i, y: Y + 10 + 20 * j, z: 910 + 20 * k, dx: 20, dy: 20, dz: 20, value: 0, support: 1 });
  const pts = Array.from({ length: 2400 }, (_, i) => [(i * 7.3) % 1200, (i * 3.1) % 1200, 1101]), t0 = performance.now();
  assert.equal(sensorsInRock({ ...at(pts), cells: many }), false);
  assert.ok(performance.now() - t0 < 3000);
});
test("said on the model's card, open or closed", () => {
  const src = readFileSync(new URL("../src/components/BlockModelCard.jsx", import.meta.url), "utf8");
  assert.ok(src.indexOf("{sensorsInRock(model) && <small") > 0 && src.indexOf("{sensorsInRock(model) && <small") < src.indexOf("{open && <>"));
});
