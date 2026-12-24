// TASKS.csv #5630 (Codex recovery review R01) — a row that is not a record (collars [null]) passed the recovery check without a word and crashed the
// app on Restore. Such rows are left out and counted, in the open project, every other tab and an opened file; the original is kept.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar, activeTab, answer } from "./helpers/saveHarness.mjs";

const [a, b] = [collar("A")[0], collar("B")[0]];
const row = (hole_id) => ({ hole_id, from: 0, to: 5, code: "BAS", depth: 5, azimuth: 0, dip: 60, values: {} });
const payload = () => ({
  version: 36, project: { name: "Mine", epsg: 26909, crsSet: true },
  collars: [a, null, b], survey: [row("A"), "x", row("B")], assays: [row("A"), 5], surfaceSamples: [null],
  layers: { lithology: [row("A"), null, []] }, customLayers: [null, { id: "c1", name: "Core", columns: [], rows: [row("B"), null] }],
});
const LEFT = ["collars (1)", "survey (1)", "assays (1)", "surfaceSamples (1)", "lithology (2)", "customLayers (1)", "Core (1)"];
const whole = (s) => {
  assert.deepEqual(s.collars.map((c) => c.hole_id), ["A", "B"]);
  assert.deepEqual([s.survey.length, s.assays.length, s.surfaceSamples.length, s.layers.lithology.length, s.customLayers.length, s.customLayers[0].rows.length], [2, 1, 0, 1, 1, 1]);
};

test("a recovery copy with rows that are not records: named, set aside, and restored without them", async () => {
  reset();
  const saved = JSON.stringify({ ...payload(), backgroundTabs: [{ name: "Other", payload: payload() }] });
  fake.autosave = saved;
  const m = await mount();
  try {
    let found;
    await m.run(async () => { found = await m.s.checkAutosave(); }, 300);
    assert.deepEqual([...found.damaged].sort(), [...LEFT, ...LEFT.map((n) => `Other: ${n}`)].sort());
    assert.deepEqual(fake.kept, [saved], "the copy as it was, set aside before anything is restored");
    await m.run(() => m.s.restoreAutosave(found.data), 300);
    whole(m.s);
    await m.run(() => m.s.switchToTab(m.s.workspaceTabs.find((t) => t.name === "Other").id), 300);
    whole(m.s);
  } finally { await m.unmount(); }
});

test("an opened file with such rows: they are left out and said, and Save asks where rather than writing over the file", async () => {
  reset();
  const m = await mount();
  try {
    let res;
    await m.run(async () => { res = await m.s.openProject({ ok: true, filePath: "C:/p/Mine.geostrix.json", name: "Mine.geostrix.json", content: JSON.stringify(payload()) }); }, 300);
    assert.equal(res.ok, true);
    assert.deepEqual([...res.dropped].sort(), [...LEFT].sort());
    whole(m.s);
    assert.equal(activeTab(m).filePath, null);
    const p = await m.save();
    assert.equal(fake.pending[0].via, "saveFile");
    await answer(m, { filePath: "C:/p/Mine 2.geostrix.json" }); await p.done;
  } finally { await m.unmount(); }
});

test("a whole file keeps its path", async () => {
  reset();
  const m = await mount();
  try {
    let res;
    await m.run(async () => { res = await m.s.openProject({ ok: true, filePath: "C:/p/W.geostrix.json", name: "W.geostrix.json", content: JSON.stringify({ ...payload(), collars: [a, b], survey: [], assays: [], surfaceSamples: [], layers: {}, customLayers: [] }) }); }, 300);
    assert.deepEqual([res.dropped, activeTab(m).filePath], [[], "C:/p/W.geostrix.json"]);
  } finally { await m.unmount(); }
});
