// TASKS.csv #5567 — 15,441 'azimuth 360° is outside 0–360°' warnings, and one summary line of 526,663 characters. 360 is north; a message
// names at most 20 and says how many more, and the CSV export still names every one (#5205). SYNTHETIC ids and numbers only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runDataQC, qcIssueRows } from "../src/lib/dataQC.js";

const id = (k) => `DH-${String(k).padStart(3, "0")}`;
const collarsOf = (n) => Array.from({ length: n }, (_, k) => ({ hole_id: id(k + 1), x: 500000 + k * 50, y: 6100000, z: 140, azimuth: 0, dip: 90, length: 200 }));
const qc = (args) => runDataQC({ project: { epsg: 32755 }, survey: [], layers: {}, assays: [], boundaries: [], ...args }).issues;

test("#5567 an azimuth of 360 is north; past it is still warned", () => {
  const collars = collarsOf(2).map((c, k) => ({ ...c, azimuth: k ? 360.5 : 360 }));
  const survey = [{ hole_id: id(1), depth: 0, azimuth: 360, dip: 60 }, { hole_id: id(1), depth: 200, azimuth: 0, dip: 60 }, { hole_id: id(2), depth: 0, azimuth: -1, dip: 60 }];
  const out = qc({ collars, survey }).filter((i) => /outside 0–360/.test(i.message)).map((i) => i.holeId);
  assert.deepEqual(out, [id(2), id(2)]);
});

// the message names 20 and counts the rest; the CSV row names all of them
const cut = (issues, re, n) => {
  const i = issues.find((x) => re.test(x.message));
  assert.ok(i, String(re));
  const named = (s) => new Set(s.match(/(DH|TP)-\d{3}/g) || []).size;
  assert.equal(named(i.message), 20, i.message);
  assert.match(i.message, new RegExp(`\\+ ${n - 20} more`));
  const [row] = qcIssueRows([i]);
  assert.equal(named(row.message), n, "every one in the CSV");
  assert.doesNotMatch(row.message, /\+ \d+ more/);
};

test("#5567 long lists are cut on screen and whole in the CSV", () => {
  const collars = collarsOf(30);
  const orphans = Array.from({ length: 25 }, (_, k) => ({ hole_id: `TP-${String(k).padStart(3, "0")}`, depth: 0, azimuth: 0, dip: 90 }));
  const N = 21, terrain = { bbox: [499000, 6099000, 503000, 6102000], gridW: N, gridH: N, elevations: new Float32Array(N * N).fill(150), noDataMask: null, name: "Synthetic terrain" };
  const litho = collars.slice(0, 22).map((c) => ({ hole_id: c.hole_id, from: 0, to: 100, value: "AND" }));
  const issues = qc({ collars, survey: orphans, terrain, layers: { litho } });
  cut(issues, /survey hole ids have no matching collar/, 25);
  cut(issues, /compared with the terrain/, 30); // every collar 10 m below
  cut(issues, /ending more than/, 22);
});

test("#5567 a short list is written as before, with nothing extra on the issue", () => {
  const issues = qc({ collars: collarsOf(3), survey: Array.from({ length: 5 }, (_, k) => ({ hole_id: `TP-${String(k).padStart(3, "0")}`, depth: 0, azimuth: 0, dip: 90 })) });
  const i = issues.find((x) => /no matching collar/.test(x.message));
  assert.doesNotMatch(i.message, /more/);
  assert.equal(i.all, undefined);
});
