// TASKS.csv #4684 (audit GS-57) — through the real store: restored beside open work, a tab the recovery copy says was saved came back unsaved.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar } from "./helpers/saveHarness.mjs";

const copy = (flag) => ({ project: { name: "Saved one" }, collars: collar("R"), ...(flag === undefined ? {} : { activeDirty: flag }), activeFilePath: "C:/p/saved.geostrix.json",
  backgroundTabs: [{ name: "B", payload: { project: { name: "B" }, collars: collar("BG") } }], autosavedAt: 1 });
const flags = (m) => m.s.workspaceTabs.map((t) => [t.name, t.id === m.s.activeTabId ? m.s.activeTabDirty : !!t.dirty]);

for (const [flag, want] of [[false, false], [true, true], [undefined, true]]) {
  test(`restored beside open work, activeDirty ${flag}: the recovered tab is ${want ? "unsaved" : "saved"}, B unsaved`, { timeout: 30000 }, async () => {
    reset(); fake.autosave = JSON.stringify(copy(flag));
    const m = await mount();
    try {
      await m.run(() => m.s.setCollars(collar("mine")));
      let r; await m.run(async () => { r = await m.s.checkAutosave(); }, 200);
      await m.run(() => m.s.restoreAutosave(r.data), 150);
      assert.deepEqual(flags(m).slice(1), [["Recovered: Saved one", want], ["B", true]]);
    } finally { await m.unmount(); }
  });
}

test("the automatic stash (new work while the question waits) keeps the flag too", { timeout: 30000 }, async () => {
  reset(); fake.autosave = JSON.stringify(copy(false));
  const m = await mount();
  try {
    await m.run(async () => { await m.s.checkAutosave(); }, 200);
    await m.run(() => m.s.setCollars(collar("mine")));
    await m.tick(250);
    assert.deepEqual(flags(m).slice(1), [["Recovered: Saved one", false], ["B", true]]);
  } finally { await m.unmount(); }
});
