// TASKS.csv #4670 — the Maps plan's kept set-up (#3604: view, collar colouring, hole ids...) was keyed by the project's name and collar count,
// so a second 'Untitled project' (or one file name in two folders) opened at the first one's view and colours. It is now kept under the
// project's key (#3953, getProjectToken().key, as #4659 did for the estimation settings): kept across a rename and a tab switch, moved by a
// reprojection (without the view when the coordinates changed), forgotten when the project closes. Session only, as before.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { useKept, planScope, keptGet, keptSet, forgetPlan, movePlan } from "../src/lib/planKept.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test("two projects of one name and collar count keep their own set-up", () => {
  const a = planScope("key-a"), b = planScope("key-b"); // two 'Untitled project' tabs, no collars
  assert.notEqual(a, b);
  keptSet(a, "colourBy", "f:prospect"); keptSet(a, "view", { cx: 1, cy: 2, mPerPx: 3 });
  assert.equal(keptGet(a, "colourBy"), "f:prospect");
  assert.equal(keptGet(b, "colourBy"), undefined);
  assert.equal(keptGet(b, "view"), undefined);
  assert.equal(planScope(null), planScope(undefined)); // no store (a bare render): one scope
  forgetPlan("key-a");
});

test("the plan kept mounted across a tab switch shows each project's own choices", async () => {
  let api;
  function Probe({ scope }) {
    const [colourBy, setColourBy] = useKept(scope, "colourBy", "");
    const [ids, setIds] = useKept(scope, "showIds", () => false);
    api = { colourBy, ids, setColourBy, setIds };
    return null;
  }
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(Probe, { scope: planScope("tab-1") })); });
  await act(async () => { api.setColourBy("max:Zn"); api.setIds((v) => !v); });
  assert.deepEqual([api.colourBy, api.ids], ["max:Zn", true]);
  await act(async () => { r.update(React.createElement(Probe, { scope: planScope("tab-2") })); }); // the other tab comes forward
  assert.deepEqual([api.colourBy, api.ids], ["", false]);
  await act(async () => { api.setIds((v) => !v); }); // an updater works from the shown project's value
  assert.equal(api.ids, true);
  assert.equal(keptGet(planScope("tab-2"), "showIds"), true);
  assert.equal(keptGet(planScope("tab-2"), "colourBy"), undefined); // never written there
  await act(async () => { r.update(React.createElement(Probe, { scope: planScope("tab-1") })); }); // and back
  assert.deepEqual([api.colourBy, api.ids], ["max:Zn", true]);
  await act(async () => { r.unmount(); });
  forgetPlan("tab-1"); forgetPlan("tab-2");
});

test("closing forgets a project's set-up; a reprojection moves it, without the view when the coordinates changed", () => {
  const a = planScope("k-a"), b = planScope("k-b");
  keptSet(a, "colourBy", "f:x"); keptSet(a, "view", { cx: 5, cy: 6, mPerPx: 1 }); keptSet(b, "showIds", true);
  forgetPlan("k-a");
  assert.equal(keptGet(a, "colourBy"), undefined);
  assert.equal(keptGet(a, "view"), undefined);
  assert.equal(keptGet(b, "showIds"), true); // another project's untouched
  keptSet(a, "colourBy", "f:x"); keptSet(a, "view", { cx: 5, cy: 6, mPerPx: 1 });
  movePlan("k-a", "k-c", { newCoordinates: true }); // Project CRS: the whole project reprojected
  assert.equal(keptGet(planScope("k-c"), "colourBy"), "f:x");
  assert.equal(keptGet(planScope("k-c"), "view"), undefined); // in the old coordinates: back to the whole project
  assert.equal(keptGet(a, "colourBy"), undefined);
  keptSet(planScope("k-c"), "view", { cx: 7, cy: 8, mPerPx: 2 });
  movePlan("k-c", "k-d"); // one object moved to its right CRS: the view still holds
  assert.deepEqual(keptGet(planScope("k-d"), "view"), { cx: 7, cy: 8, mPerPx: 2 });
  movePlan("k-none", "k-e"); // nothing kept: nothing made
  assert.equal(keptGet(planScope("k-e"), "colourBy"), undefined);
  forgetPlan("k-b"); forgetPlan("k-d");
});

test("the plan and the store use the project key; the store loads planKept.js only on demand (startup budget)", () => {
  const plan = read("../src/components/MapsPlanView.jsx");
  assert.match(plan, /const scope = planScope\(getProjectToken\?\.\(\)\.key\);/);
  assert.doesNotMatch(plan, /planScope\(project, allCollars\)/);
  const store = read("../src/lib/store.jsx");
  assert.doesNotMatch(store, /^import .*planKept/m); // a static import would put it in the startup bundle
  assert.match(store, /const planKeptModule = \(\) => import\("\.\/planKept\.js"\);/);
  assert.match(store, /forgetEstimates\(key\); planKeptModule\(\)\.then\(\(m\) => m\.forgetPlan\(key\)\);/);
  assert.equal((store.match(/ movePlan\(keyBefore, projectKeyRef\.current/g) || []).length, 2); // both reprojections
  assert.equal((store.match(/const \{ reprojectProject, assertFreshRun, movePlan \} = await import\("\.\/projectReproject\.js"\);/g) || []).length, 2); // #4687: with the module both load
  assert.match(read("../src/lib/projectReproject.js"), /^export \{ movePlan \} from "\.\/planKept\.js";/m);
  assert.match(store, / movePlan\(keyBefore, projectKeyRef\.current, \{ newCoordinates: true \}\)/);
});
