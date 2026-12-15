// TASKS.csv #4972 — negative and zero chainages keep the line pointing the way the chainage increases
import test from "node:test";
import assert from "node:assert/strict";
import { lineFromTwoPoints, lineGeometry } from "../src/lib/dcip.js";
import { fitStationLine } from "../src/lib/dcipStations.js";

const at = (L, s) => lineGeometry([L.x0, L.y0], [L.x1, L.y1], L.scale).at(s);
const near = (p, q, why) => assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6, `${why}: ${p} is not ${q}`);
// chainage increases east: easting = 1000 + s
const CASES = [[-100, -50], [-50, -100], [-100, 0], [0, -100], [-100, 50], [50, -100], [0, 50], [100, 50]];

test("#4972 two points: both land where given, whatever the signs", () => {
  for (const [s1, s2] of CASES) {
    const L = lineFromTwoPoints({ s1, x1: 1000 + s1, y1: 500, s2, x2: 1000 + s2, y2: 500 });
    for (const s of [s1, s2, -300, 0, 300]) near(at(L, s), [1000 + s, 500], `${s1},${s2} at ${s}`);
  }
});
test("#4972 station fit: stations at or below chainage 0 are placed where they were surveyed", () => {
  for (const chain of [[-100, -50], [-100, -50, 0], [-100, 0, 50]]) {
    const fit = fitStationLine(chain.map((s) => ({ s, x: 1000 + s, y: 500 })));
    const L = { x0: fit.start[0], y0: fit.start[1], x1: fit.end[0], y1: fit.end[1], scale: fit.scale };
    for (const s of [...chain, 200]) near(at(L, s), [1000 + s, 500], `${chain} at ${s}`);
  }
});
