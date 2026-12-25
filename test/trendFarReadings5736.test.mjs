// TASKS.csv #5736 — the Trend helper told only when the MIDDLE reading was far from the holes, so 12 outcrops 5 km away turned the mean of 20 near ones by 10° ('strong', no
// warning). The far ones are counted, and where they turn the mean by more than 5° the card says so and is at most fair. SYNTHETIC data.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trendCandidates } from "../src/lib/trendCandidates.js";
import { setUnitsProject } from "../src/lib/metreUnits.js";
import { installEpsgRegistry } from "../src/lib/crsDefs.js";
installEpsgRegistry(JSON.parse(readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
test.after(() => setUnitsProject(null));

const beds = (n, dip, x) => Array.from({ length: n }, (_, i) => ({ kind: "bedding", dip: dip + [0, 1, -1][i % 3], dipDir: 120 + [1, -1][i % 2], x: x == null ? null : x + i, y: 200 }));
const card = (structures, u = 1) => trendCandidates({ structures: structures.map((r) => ({ ...r, x: r.x == null ? null : r.x / u, y: r.y / u })), drillingPts: [[0, 0], [400, 0], [0, 400], [400, 400]].map(([x, y]) => ({ x: x / u, y: y / u, z: 0 })) }).candidates[0];
const said = (c) => c.warnings.filter((w) => /km/.test(w));

test("#5736 a far minority that turns the mean is told, and the card is no more than fair; in metres and in feet", () => {
  for (const [project, u] of [[{ epsg: 26910, crsSet: true }, 1], [{ epsg: 2285, crsSet: true }, 1200 / 3937]]) {
    setUnitsProject(project);
    const c = card([...beds(20, 55, 100), ...beds(12, 30, 5400)], u);
    assert.deepEqual([c.n, c.strength, said(c)], [32, "fair", ["Readings over 1 km away (12) turn it by 9°."]], JSON.stringify(project));
    assert.deepEqual(said(card([...beds(20, 55, 100), ...beds(12, 30, 1300)], u)), [], "900 m from the drilling is near");
  }
  setUnitsProject(null);
});

test("#5736 far readings that agree with the near ones change nothing", () => {
  const c = card([...beds(20, 55, 100), ...beds(12, 56, 5400)]);
  assert.deepEqual([c.strength, said(c)], ["strong", []]);
});

test("#5736 readings with no place are not far; a far majority says both; all far, or too few near, only the distance", () => {
  assert.deepEqual(said(card([...beds(20, 55, null), ...beds(12, 30, 5400)])), ["The readings are far from this zone (about 5.0 km).", "Readings over 1 km away (12) turn it by 9°."]);
  assert.deepEqual(said(card([...beds(6, 55, 100), ...beds(30, 30, 5400)])), ["The readings are far from this zone (about 5.0 km).", "Readings over 1 km away (30) turn it by 21°."]);
  assert.deepEqual(said(card(beds(12, 30, 5400))), ["The readings are far from this zone (about 5.0 km)."]);
  assert.deepEqual(said(card([...beds(2, 55, 100), ...beds(12, 30, 5400)])), ["The readings are far from this zone (about 5.0 km)."]);
});

test("#5736 a few rough readings of one plane, some near and some far, are not said to turn it (under 5 % of 300 made-up projects); 25° apart they mostly are", () => {
  let s = 7; const u = () => (s = (s * 16807) % 2147483647) / 2147483647, g = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
  const rough = (n, dip, x) => Array.from({ length: n }, () => ({ kind: "bedding", dip: Math.min(90, Math.max(0, dip + 10 * g())), dipDir: 120 + 14 * g(), x, y: 200 }));
  const rate = (farDip) => { let hit = 0; for (let k = 0; k < 300; k++) if (card([...rough(8, 50, 100), ...rough(6, farDip, 5400)])?.warnings.some((w) => /turn it by/.test(w))) hit++; return hit / 300; };
  const same = rate(50), other = rate(25);
  assert.ok(same < 0.05 && other > 0.7, `${same} ${other}`);
});
