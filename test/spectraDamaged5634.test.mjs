// TASKS.csv #5634 — a spectra set that is damaged in a project file is left out and named (as a null row is, #5630), on open and on recovery, so
// nothing that reads the spectra ever meets one; a sound set, and a set of a hole that is not in the collars, are kept.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset } from "./helpers/saveHarness.mjs";
import { countOf, holeReadings, valuesOf } from "../src/lib/spectra/sets.js";

const collars = ["A", "B"].map((id, i) => ({ hole_id: id, x: 500000 + i * 50, y: 5300000, z: 300, azimuth: 0, dip: 90, length: 100 }));
const b64 = (values) => Buffer.from(new Uint16Array(values).fill(5000).buffer).toString("base64");
const data = b64(10);
const good = { id: "g", name: "good.csv", from: 1300, step: 2, n: 5, hole: ["A", "B"], at: [1, 2], to: [null, 2.5], data };
const bad = (over) => ({ ...good, id: "b", name: "bad.csv", ...over });
const payload = (spectra) => ({ version: 36, project: { name: "p", epsg: 26917, crsSet: true, spectra }, collars, survey: [], layers: {}, customLayers: [] });

// -> the store after opening a file that holds these spectra
async function opened(t, spectra) {
  reset();
  const m = await mount();
  t.after(() => m.unmount());
  const res = await (await m.run(() => m.s.openProject({ ok: true, content: JSON.stringify(payload(spectra)), filePath: "C:/p/d.geostrix.json" }), 700));
  assert.equal(res.ok, true, res.error);
  return { m, res };
}
// what reads and edits the spectra works
async function usable(m) {
  const s = m.s.project.spectra;
  countOf(s);
  for (const r of holeReadings(s, "A")) assert.ok(valuesOf(r.set, r.i).every((v) => v === 0.5));
  await m.run(() => m.s.renameHole("A", "A2"), 500);
  await m.run(() => m.s.deleteHole("B"), 500);
  assert.equal(m.s.collars.length, 1);
}

const ONE_BAD = {
  "a set is null": null,
  "the hole list is null": bad({ hole: null }),
  "the data is not base64": bad({ data: `${"%".repeat(27)}=` }),
  "the data is missing": bad({ data: undefined }),
  "the data is cut short": bad({ data: data.slice(0, 8) }),
  "the depths are missing": bad({ at: undefined }),
  "a depth is not a number": bad({ at: [1, null] }),
  "the lists differ in length": bad({ to: [null] }),
  "n is missing": bad({ n: undefined }),
  "a hole is not a name": bad({ hole: ["A", null] }),
  "the set has no id": bad({ id: undefined }),
};
for (const [what, set] of Object.entries(ONE_BAD)) {
  test(`open: ${what}: that set is left out and named, the other opened`, { timeout: 60000 }, async (t) => {
    const { m, res } = await opened(t, { sets: [good, set] });
    assert.deepEqual(res.dropped, [set?.name ? "spectra (bad.csv)" : "spectra (set 2)"]);
    assert.deepEqual(m.s.project.spectra.sets, [good]);
    await usable(m);
  });
}
for (const [what, spectra] of Object.entries({ "no list of sets": {}, "a word": "x", "sets is a word": { sets: "x" }, "a list": [good] })) {
  test(`open: the spectra are ${what}: left out and named`, { timeout: 60000 }, async (t) => {
    const { m, res } = await opened(t, spectra);
    assert.deepEqual(res.dropped, ["spectra"]);
    assert.equal(m.s.project.spectra, undefined);
    await usable(m);
  });
}

test("open: sound sets are kept as they are, with nothing said; one of a hole that is not in the collars too", { timeout: 60000 }, async (t) => {
  const other = bad({ id: "o", name: "other.csv", hole: ["ZZ", "ZZ"] });
  const { m, res } = await opened(t, { sets: [good, other] });
  assert.deepEqual(res.dropped, []);
  assert.deepEqual(m.s.project.spectra.sets, [good, other]);
});

test("open: hole names written as numbers are read as text", { timeout: 60000 }, async (t) => {
  const { m, res } = await opened(t, { sets: [bad({ hole: [1, 2] })] });
  assert.deepEqual(res.dropped, []);
  assert.deepEqual(m.s.project.spectra.sets[0].hole, ["1", "2"]);
});

test("recovery: damaged sets are named, the copy is kept aside, and every tab comes back with its sound sets", { timeout: 60000 }, async (t) => {
  reset();
  fake.autosave = JSON.stringify({ ...payload({ sets: [good, bad({ data: undefined })] }), backgroundTabs: [{ name: "Other", payload: payload({ sets: [bad({ hole: null }), good] }) }] });
  const m = await mount();
  t.after(() => m.unmount());
  const offer = await (await m.run(async () => m.s.checkAutosave(), 1500));
  assert.deepEqual(offer.damaged, ["spectra (bad.csv)", "Other: spectra (bad.csv)"]);
  assert.ok(offer.kept, "the copy as it was is kept aside");
  await m.run(() => m.s.restoreAutosave(offer.data), 1500);
  assert.deepEqual(m.s.project.spectra.sets, [good]);
  const other = m.s.workspaceTabs.find((x) => x.name === "Other");
  await m.run(() => m.s.switchToTab(other.id), 1500);
  assert.deepEqual(m.s.project.spectra.sets, [good]);
  await usable(m);
});
