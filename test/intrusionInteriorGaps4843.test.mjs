// TASKS.csv #4843 (Codex audit 22, GS-201) — an intrusion body's cap filled terrain gaps INSIDE the outline with the lowest outline ground and
// said nothing: only outline points were counted (filledTop), so a 400 m square over a terrain with no ground in its centre reported none. The
// cap's points inside the outline are counted apart (filledInside of insidePoints), the run says both, and an outline point in a gap is built
// at the ground the notice names (its nearest outline point's), not the lowest. Made-up ground.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { intrusionBody } from "../src/lib/intrusionBody.js";
import { buildIntrusionBodies } from "../src/modules/viewer/intrusionRun.js";

const E0 = 500000, N0 = 6000000, C = [E0 + 200, N0 + 200];
const square = [[E0, N0], [E0 + 400, N0], [E0 + 400, N0 + 400], [E0, N0 + 400], [E0, N0]];
const inBox = () => true;
const hole = (x, y) => (Math.hypot(x - C[0], y - C[1]) < 120 ? NaN : 500 + (x - E0) * 0.1); // no ground in the centre
const edge = (x, y) => (x > E0 + 390 && y > N0 + 150 && y < N0 + 250 ? NaN : 500 + (y - N0) * 0.2); // a short gap on the east edge
const full = (x, y) => 500 + (x - E0) * 0.1;

test("a missing centre is counted as inside points, not outline points", () => {
  const b = intrusionBody(square, hole, { depthM: 100, inTerrain: inBox });
  assert.equal(b.filledTop, 0);
  assert.ok(b.filledInside > 0 && b.filledInside < b.insidePoints, `${b.filledInside} of ${b.insidePoints}`);
});

test("an edge gap is counted on the outline and built at its nearest outline ground; complete terrain fills nothing", () => {
  const b = intrusionBody(square, edge, { depthM: 100, inTerrain: inBox });
  assert.ok(b.filledTop > 0, "outline points filled");
  const X = b.positions;
  for (let v = 0; v < X.length / 3; v++) {
    if (X[3 * v + 2] === b.baseZ || Math.abs(X[3 * v] - (E0 + 400)) > 1e-6 || !(X[3 * v + 1] > N0 + 160 && X[3 * v + 1] < N0 + 240)) continue;
    assert.ok(X[3 * v + 2] > 520, `east-edge point at N ${X[3 * v + 1] - N0}: ${X[3 * v + 2]} (the lowest outline ground is 500)`);
  }
  const f = intrusionBody(square, full, { depthM: 100, inTerrain: inBox });
  assert.equal(f.filledTop, 0);
  assert.equal(f.filledInside, 0);
});

test("the run says inside fills and returns them", () => {
  const notices = [];
  const terrain = { bbox: [E0 - 100, N0 - 100, E0 + 500, N0 + 500], gridW: 61, gridH: 61, elevations: Float32Array.from({ length: 61 * 61 }, (_, k) => { const x = E0 - 100 + (k % 61) * 10, y = N0 + 500 - Math.floor(k / 61) * 10; /* row 0 = north */ return Math.hypot(x - C[0], y - C[1]) < 120 ? NaN : 500; }) };
  const group = { add() {}, remove() {}, children: [] };
  const r = buildIntrusionBodies({ layer: { features: [{ attributes: { UNIT: "Kqm" }, parts: [square] }], categories: [] }, field: "UNIT", units: ["Kqm"], depthM: 100, wallDip: 90, flare: "out" }, {
    implicitGroupRef: { current: group }, implicitMeshesRef: { current: {} }, originRef: { current: { x: 0, y: 0, z: 0 } },
    setImplicitSurfaces() {}, setNotices: (f) => notices.push(...f([])), terrain,
  });
  assert.ok(r.gapFilled?.inside > 0, JSON.stringify(r) + notices.map((n) => n.text ?? n).join(" | "));
  assert.ok(notices.some((n) => /inside/.test(String(n.text ?? n))), notices.map((n) => n.text ?? n).join(" | "));
  const panel = readFileSync(new URL("../src/components/MapModelPanel.jsx", import.meta.url), "utf8");
  assert.match(panel, /bodyMsg\.gapFilled\.inside/);
});
