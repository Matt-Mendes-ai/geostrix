// TASKS.csv #4805 (audit GS-167) — a recovery copy whose list of other tabs is not a list, or holds entries that are not tabs, must not stop
// the next autosave (it called .filter on an object) or take the good tabs with it.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar, activeTab } from "./helpers/saveHarness.mjs";

const copy = (backgroundTabs) => JSON.stringify({ project: { name: "Main" }, collars: collar("R"), activeDirty: true, backgroundTabs, autosavedAt: 1 });
const offered = async (m) => { let r; await m.run(async () => { r = await m.s.checkAutosave(); }, 300); return r; };
const names = (m) => m.s.workspaceTabs.map((t) => t.name);
const good = { name: "Good", payload: { project: { name: "Good" }, collars: collar("G") } };

for (const bad of [{ a: 1 }, { length: 2 }, "tabs", 7, true, false, 0]) {
  test(`backgroundTabs ${JSON.stringify(bad)}: the shown project is offered and new work is still autosaved`, { timeout: 30000 }, async () => {
    reset(); fake.autosave = copy(bad);
    const m = await mount();
    try {
      const found = await offered(m);
      assert.deepEqual([found.projectName, found.otherTabs, found.damaged], ["Main", [], ["backgroundTabs"]]);
      assert.equal(fake.kept.length, 1, "the copy as it was is set aside");
      await m.run(() => m.s.setCollars(collar("mine")));
      await m.tick(300); await m.tick(300);
      assert.deepEqual(names(m).slice(1), ["Recovered: Main"]);
      assert.equal(JSON.parse(fake.autosave).collars[0].hole_id, "mine");
    } finally { await m.unmount(); }
  });
}

test("entries that are not tabs are left out and named; the good one comes back", { timeout: 30000 }, async () => {
  reset(); fake.autosave = copy([null, 5, { name: "No project" }, good]);
  const m = await mount();
  try {
    const found = await offered(m);
    assert.deepEqual([found.otherTabs, found.damaged], [["Good"], ["?", "?", "No project"]]);
    await m.run(() => m.s.restoreAutosave(found.data), 300);
    assert.equal(activeTab(m).dirty, false); assert.equal(m.s.collars[0].hole_id, "R");
    assert.deepEqual(names(m).slice(1), ["Good"]);
  } finally { await m.unmount(); }
});
