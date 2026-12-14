// TASKS.csv #4622 (audit of 5dd0fc2, finding 2) — contactFit measured every step-th contact once there were more than 2,000 (the fit ran
// on the main thread and the distance search was slow, #4626), then reported the worst of that sample as the worst of all of them, with n
// counting all of them. 2,001 contacts with one 50 m outlier at index 1 said "worst 0 m". The search is fast now: every contact is
// measured. Synthetic only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contactFit } from "../src/lib/viewer/contactFit.js";

// a flat mesh at z = 0 over 3 km x 3 km: two triangles
const verts = [[0, 0, 0], [3000, 0, 0], [3000, 3000, 0], [0, 3000, 0]], faces = [[0, 1, 2], [0, 2, 3]];
const onPlane = (n) => Array.from({ length: n }, (_, i) => [100 + (i % 55) * 50, 100 + (Math.floor(i / 55) % 55) * 50, 0]); // on the mesh, repeating past 3,025

test("#4622 2,001 contacts, one 50 m outlier at index 1: the worst miss is 50 m", () => {
  const pts = onPlane(2001);
  pts[1] = [pts[1][0], pts[1][1], 50];
  const fit = contactFit(pts, verts, faces);
  assert.ok(Math.abs(fit.worst - 50) < 1e-9, `worst ${fit.worst}`); // the other 2,000 lie on the mesh (a 1e-13 m rounding)
  assert.equal(fit.n, 2001);
  assert.ok(fit.typical < 1e-9);
});

test("#4622 the audit's own case: one triangle, (1, 1, 0) 2,001 times, index 1 at (1, 1, 50); outliers around the old 2,000 threshold", () => {
  const tv = [[0, 0, 0], [20, 0, 0], [0, 20, 0]], tf = [[0, 1, 2]];
  for (const n of [1999, 2000, 2001, 2002, 4001]) {
    for (const at of [0, 1, 2, 1998, 1999, 2000, n - 1].filter((i) => i < n)) {
      const pts = Array.from({ length: n }, () => [1, 1, 0]);
      pts[at] = [1, 1, 50];
      const fit = contactFit(pts, tv, tf);
      assert.deepEqual([fit.n, fit.worst, fit.typical], [n, 50, 0], `${n} contacts, outlier at ${at}`);
    }
  }
});

test("#4622 every contact counts, wherever the outlier is and however many there are", () => {
  for (const [n, at] of [[2001, 2000], [4000, 3999], [10007, 5]]) {
    const pts = onPlane(n);
    pts[at] = [pts[at][0], pts[at][1], -37.5];
    const fit = contactFit(pts, verts, faces);
    assert.equal(fit.n, n);
    assert.ok(Math.abs(fit.worst - 37.5) < 1e-9, `${n} contacts, outlier at ${at}: worst ${fit.worst}`);
  }
  // 60,000 contacts: no spread of the distances into Math.max (a call-stack limit), one pass
  const many = onPlane(60000);
  many[59999] = [many[59999][0], many[59999][1], 12];
  assert.ok(Math.abs(contactFit(many, verts, faces).worst - 12) < 1e-9);
});

test("#4622 n is the contacts measured; a contact that is not a number is not one of them", () => {
  const pts = onPlane(10);
  pts[3] = [NaN, 0, 0];
  pts[4] = [pts[4][0], pts[4][1], 8];
  const fit = contactFit(pts, verts, faces);
  assert.equal(fit.n, 9);
  assert.ok(Math.abs(fit.worst - 8) < 1e-9);
  assert.equal(contactFit([[NaN, 0, 0]], verts, faces), null);
});

test("#4622 the run's message and record still say the n and the worst they now measure", () => {
  const src = readFileSync(new URL("../src/lib/viewer/contactFit.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /MAX_FIT_POINTS|i % step/, "no thinning left");
  const runs = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(runs, /contactFit: \{ points: fit\.n, typicalMissM: \+fit\.typical\.toFixed\(2\), worstMissM: \+fit\.worst\.toFixed\(2\)/);
});
