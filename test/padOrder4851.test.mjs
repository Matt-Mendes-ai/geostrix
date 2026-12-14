// TASKS.csv #4851 — drill pads are grouped by where the collars are, not by the order the holes arrive in, and the estimator and the dialog use one rule. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { drillSitesOf } from "../src/lib/estimation.js";
import { sitesAndNearest } from "../src/lib/holeSpacing.js";

const perms = (a) => (a.length < 2 ? [a] : a.flatMap((v, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [v, ...p])));
const partition = (ids, siteOf) => ids.map((id) => ids.filter((o) => siteOf.get(o) === siteOf.get(id)).join("")).sort().join("|");

// collars 0, 2, 4 m and one far pad-mate pair, so the pad rule gives its 3 m floor
const xs = { a: 0, b: 2, c: 4, d: 30, e: 60 };

test("#4851 every order of the holes gives the same pads", () => {
  const seen = new Set();
  for (const p of perms(Object.keys(xs))) seen.add(partition(Object.keys(xs), drillSitesOf(new Map(p.map((id) => [id, [{ x: xs[id], y: 0, z: 0 }]])))));
  assert.equal(seen.size, 1, [...seen].join(" / "));
});

test("#4851 every order of the collars gives the same sites in the dialog, and as many as the estimator counts", () => {
  const seen = new Set();
  for (const p of perms(Object.keys(xs))) seen.add(JSON.stringify(sitesAndNearest(p.map((id) => ({ x: xs[id], y: 0 })), 3).sites.map((s) => [s.x, s.n]).sort((u, v) => u[0] - v[0])));
  assert.equal(seen.size, 1, [...seen].join(" / "));
  const est = drillSitesOf(new Map(Object.keys(xs).map((id) => [id, [{ x: xs[id], y: 0, z: 0 }]])));
  assert.equal(new Set(est.values()).size, sitesAndNearest(Object.values(xs).map((x) => ({ x, y: 0 })), 3).sites.length);
});

test("#4851 a flat hole's pad does not depend on the order of its samples", () => {
  const flat = [{ x: 0, y: 0, z: 0 }, { x: 40, y: 0, z: 0 }], others = [["n", [{ x: 1, y: 0, z: 0 }]], ["m", [{ x: 41, y: 40, z: 0 }]], ["o", [{ x: 200, y: 0, z: 0 }]]];
  const read = (arr) => partition(["f", "n", "m", "o"], drillSitesOf(new Map([["f", arr], ...others])));
  assert.equal(read(flat), read([...flat].reverse()));
});
