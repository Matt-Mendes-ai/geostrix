// TASKS.csv #4680 / #4681 (audit GS-53, GS-54) — through the real store: a project with only layout edits was "empty" (not autosaved, and
// replaced by a recovery); a settings change (CRS chosen, local grid, rates, programs, classes, currency) did not mark it unsaved.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, answer, collar, activeTab, wait } from "./helpers/saveHarness.mjs";

const copy = JSON.stringify({ project: { name: "Crashed" }, collars: collar("R"), autosavedAt: 1 });
const saveAs = async (m, file) => { const p = await m.save(); await answer(m, { filePath: file }); await p.done; };
const restore = async (m) => { let r; await m.run(async () => { r = await m.s.checkAutosave(); }, 200); await m.run(() => m.s.restoreAutosave(r.data), 100); };
const pages = (text) => JSON.parse(text).layoutPages.map((p) => p.name);

for (const [what, edit, want] of [["a second page", (m) => m.s.addLayoutPage("Plan 2"), ["Page 1", "Plan 2"]], ["a renamed page", (m) => m.s.renameLayoutPage(m.s.layoutPages[0].id, "Draft"), ["Draft"]]]) {
  test(`${what} alone is autosaved, and a recovery opens beside it`, { timeout: 30000 }, async () => {
    reset();
    const m = await mount();
    try {
      await m.run(() => edit(m), 100);
      assert.equal(m.s.activeTabDirty, true);
      await m.tick();
      assert.deepEqual(pages(fake.autosave || '{"layoutPages":[]}'), want);
    } finally { await m.unmount(); }
    reset(); fake.autosave = copy;
    const m2 = await mount();
    try {
      await m2.run(() => edit(m2), 100);
      await restore(m2);
      assert.equal(m2.s.workspaceTabs.length, 2, "the recovered work comes as its own tab");
      assert.deepEqual(m2.s.layoutPages.map((p) => p.name), want, "the edited pages are still shown");
    } finally { await m2.unmount(); }
  });
}

test("removing the last hole keeps a recovery copy of the layout; an untouched project writes none", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await m.tick();
    assert.equal(fake.autosave, null); assert.equal(m.s.projectIsEmpty, true);
    await m.run(() => m.s.setCollars(collar("A")));
    await m.run(() => m.s.addLayoutPage("Plan 2"), 100);
    await m.tick();
    await m.run(() => m.s.setCollars([]));
    await m.tick();
    assert.deepEqual(pages(fake.autosave || '{"layoutPages":[]}'), ["Page 1", "Plan 2"]);
    assert.equal(m.s.projectIsEmpty, true, "still no data: an import may adopt its coordinate system");
  } finally { await m.unmount(); }
});

const SETTINGS = [
  ["the CRS chosen, same code as the placeholder", (s) => s.setEpsg(3156), (p) => p.crsSet === true],
  ["a local grid", (s) => s.setLocalGrid("Grid A"), (p) => p.localGrid?.name === "Grid A"],
  ["a drilling rate", (s) => s.setDrillRates({ DD: 400 }), (p) => p.drillRates?.DD === 400],
  ["a drilling program", (s) => s.setDrillPrograms([{ id: "p2", name: "Phase 2", versions: [] }]), (p) => p.drillPrograms?.[0]?.name === "Phase 2"],
  ["a structure code class", (s) => s.setStructureCodeClasses({ A: "fault" }), (p) => p.structureCodeClasses?.A === "fault"],
  ["the currency", (s) => s.setProjectCurrency("EUR"), (p) => p.currency === "EUR"],
  ["the data credit", (s) => s.setProjectDataCredit("Someone"), (p) => p.dataCredit === "Someone"],
  ["the sheet title", (s) => s.setProjectTitle("North zone"), (p) => p.title === "North zone"],
  ["the mine grid", (s) => s.setMineGrid({ name: "Mine", tie: { a: 1 } }), (p) => p.mineGrid?.name === "Mine"],
];
for (const [what, edit, has] of SETTINGS) {
  test(`${what} marks the project unsaved, is autosaved and recovered; a save makes it clean`, { timeout: 30000 }, async () => {
    reset();
    const m = await mount();
    try {
      await saveAs(m, "C:/p/one.geostrix.json");
      await m.run(async () => wait(30));
      assert.equal(m.s.activeTabDirty, false, "clean to start");
      await m.run(() => edit(m.s), 60);
      assert.equal(m.s.activeTabDirty, true);
      await m.tick();
      assert.ok(fake.autosave && has(JSON.parse(fake.autosave).project), "in the recovery copy");
      const p = await m.save(); await answer(m); await p.done;
      await m.run(async () => wait(30));
      assert.equal(m.s.activeTabDirty, false, "clean after the save");
      // asking for the value it already has is not an edit
      await m.run(() => edit(m.s), 60);
      assert.equal(m.s.activeTabDirty, false, "unchanged");
    } finally { await m.unmount(); }
  });
}

test("Save As to another name, and the title a first save keeps, leave the project clean", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await m.run(() => m.s.setProjectName("Named by hand"));
    await m.run(() => m.s.setCollars(collar("A")));
    await saveAs(m, "C:/p/first.geostrix.json");
    const p = await m.save({ saveAs: true }); await answer(m, { filePath: "C:/p/second.geostrix.json" }); await p.done;
    await m.run(async () => wait(60));
    assert.equal(activeTab(m).name, "second"); assert.equal(m.s.activeTabDirty, false);
  } finally { await m.unmount(); }
});
