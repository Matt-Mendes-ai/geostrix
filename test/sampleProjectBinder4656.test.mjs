// TASKS.csv #4656 (Matt, 2026-12-13) — Woodjam's late parts (ZTEM, assays, IP lines, notices) went to the project opened in another tab
// while it was still loading. lib/projectBinder.js holds a loader's writes until its own project is shown again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createProjectBinder } from "../src/lib/projectBinder.js";

// two tabs, each with its own project key, as the store's tokens carry them
function fakeTabs() {
  const state = { shown: "A", open: new Set(["A", "B"]), data: { A: [], B: [] } };
  const binder = createProjectBinder((t) => t.key === state.shown, (t) => state.open.has(t.key));
  const addTo = (v) => state.data[state.shown].push(v); // a store setter: writes into whatever project is shown
  return { state, binder, addTo };
}

test("a write while the loader's project is shown goes straight through", () => {
  const { state, binder, addTo } = fakeTabs();
  binder.bind({ key: "A" }, addTo)("ztem");
  assert.deepEqual(state.data, { A: ["ztem"], B: [] });
  assert.equal(binder.pending(), 0);
});

test("a write after a switch to another tab waits, then lands in its own project when that tab is shown", () => {
  const { state, binder, addTo } = fakeTabs();
  const add = binder.bind({ key: "A" }, addTo);
  state.shown = "B"; // the user opened another project beside it
  add("ztem"); add("assays");
  binder.flush(); // a switch that is not back to A changes nothing
  assert.deepEqual(state.data, { A: [], B: [] }, "nothing in the other project");
  state.shown = "A"; binder.flush();
  assert.deepEqual(state.data, { A: ["ztem", "assays"], B: [] });
  assert.equal(binder.pending(), 0);
});

test("functional updaters are applied to the project's own state, in order", () => {
  const st = { shown: "A", A: 1, B: 100 };
  const binder = createProjectBinder((t) => t.key === st.shown, () => true);
  const set = (u) => { st[st.shown] = typeof u === "function" ? u(st[st.shown]) : u; };
  const s = binder.bind({ key: "A" }, set);
  st.shown = "B"; s((p) => p + 1); s((p) => p * 10);
  st.shown = "A"; binder.flush();
  assert.equal(st.A, 20); assert.equal(st.B, 100);
});

test("a closed tab's writes are dropped and its waiter told so", async () => {
  const { state, binder, addTo } = fakeTabs();
  state.shown = "B";
  const add = binder.bind({ key: "A" }, addTo);
  add("ztem");
  const waiting = binder.untilShown({ key: "A" });
  state.open.delete("A"); binder.flush();
  assert.equal(await waiting, false);
  assert.equal(binder.pending(), 0);
  add("late"); // after the close: not queued at all
  assert.equal(binder.pending(), 0);
  assert.deepEqual(state.data.B, []);
});

test("untilShown resolves at once for the shown project and later for a background one", async () => {
  const { state, binder } = fakeTabs();
  assert.equal(await binder.untilShown({ key: "A" }), true);
  state.shown = "B";
  let done = false; const p = binder.untilShown({ key: "A" }).then((v) => { done = v; });
  binder.flush(); await Promise.resolve(); assert.equal(done, false);
  state.shown = "A"; binder.flush(); await p; assert.equal(done, true);
});

test("bindStore binds only the write functions; reads pass through", () => {
  const { state, binder } = fakeTabs();
  const store = { project: { epsg: 26910 }, addMapLayer: (v) => state.data[state.shown].push(v), getProjectToken: () => ({ key: state.shown }) };
  const st = binder.bindStore({ key: "A" }, store);
  state.shown = "B";
  assert.equal(st.project.epsg, 26910);
  assert.deepEqual(st.getProjectToken(), { key: "B" }, "a read is not queued");
  st.addMapLayer("geology");
  assert.deepEqual(state.data, { A: [], B: [] });
  state.shown = "A"; binder.flush();
  assert.deepEqual(state.data.A, ["geology"]);
});

test("the 3D View's sample loader is bound to the project that opened it", () => {
  const src = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  const i = src.indexOf("const loadSample = async (which) =>");
  assert.ok(i > 0);
  const wrap = src.slice(i, src.indexOf("const loadSampleBound = async", i));
  for (const s of ["getProjectToken()", "bindStore(tok, store)", "setNoticesToTab(id, u)", "b(setAssays)", "b(addVoxelModel)", "b(addOmfObject)", "b(saveDcipLine)", "b(setStoreCustomLayers)", "untilShown(tok)"]) assert.ok(wrap.includes(s), s);
  assert.match(src, /sampleBinder\.flush\(\)/, "flushed on a tab switch");
  const body = readFileSync(new URL("../src/modules/viewer/sampleExtras.js", import.meta.url), "utf8"); // #4712: the body moved there
  assert.match(body, /const ok = await loadSampleProject\(which\);\s*\n\s*if \(ok && !\(await untilShown\(\)\)\) return;/, "waits for its project after the import queue");
});
