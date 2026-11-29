// TASKS.csv #4139 — a ground built from the stations' own elevations (Inversion > "Ground from the stations' own elevations…") took every
// elevation as it was: an elevation of 0.3 m among 300 m, and one spot read twice 315 m apart, spread the inverse-distance ground on Blake
// River from -104 to 556 m. elevationOutliers (lib/terrainFromPoints.js) flags an elevation far from its 8 nearest stations' median; the
// ground leaves those out between stations and says how many. Synthetic stations only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { elevationOutliers, terrainFromSurveyElevations } from "../src/lib/terrainFromPoints.js";

function survey() {
  const pts = [];
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  for (let j = 0; j < 30; j++) for (let i = 0; i < 30; i++) {
    const x = 600000 + 400 * i + 80 * rnd(), y = 5300000 + 400 * j + 80 * rnd();
    pts.push({ x, y, z: 300 + 40 * Math.sin(i / 5) + 30 * Math.cos(j / 4) + 6 * rnd() });
  }
  return pts;
}

test("#4139: a smooth survey flags nothing; an elevation of 0 and a spot read twice 300 m apart are flagged", () => {
  const clean = survey();
  const P = (pts) => pts.map((p) => ({ x: p.x, y: p.y, value: p.z }));
  assert.equal(elevationOutliers(P(clean)).idx.size, 0, "no station of a smooth survey is flagged");
  const bad = survey();
  bad[250].z = 0.3;
  bad.push({ x: bad[500].x, y: bad[500].y, z: bad[500].z + 300 });
  const o = elevationOutliers(P(bad));
  assert.deepEqual([...o.idx].sort((a, b) => a - b), [250, bad.length - 1]);
  assert.ok(o.thresholdM >= 30 && o.maxM > 290, JSON.stringify(o));
  const g = terrainFromSurveyElevations(bad, { sensorHeight: 0 });
  assert.equal(g.stats.outliers, 2);
  assert.equal(g.stats.stations, bad.length, "every station is still counted");
  assert.ok(g.stats.zmin > 200 && g.stats.zmax < 400, `the ground stays within the survey's own range (${g.stats.zmin} to ${g.stats.zmax})`);
  const g0 = terrainFromSurveyElevations(clean, { sensorHeight: 0 });
  assert.equal(g0.stats.outliers, 0);
});

test("#4139: the Inversion pane says how many were left out", () => {
  const pane = readFileSync(new URL("../src/components/InversionPanel.jsx", import.meta.url), "utf8");
  assert.match(pane, /t\.stats\.outliers \? " " \+ tr\("\{n\} station\(s\) over \{m\} m off their neighbours' elevations \(up to \{max\} m\): left out of the ground\."/);
});
