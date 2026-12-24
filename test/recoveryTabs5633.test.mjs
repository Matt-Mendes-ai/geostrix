// TASKS.csv #5633 (Codex recovery review R07) — another tab's copy that was empty, or from a newer GeoStrix, came back without the notice the open
// project gets. Each tab is checked as the open project is.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar, activeTab, answer } from "./helpers/saveHarness.mjs";

const base = (id, version = 36) => ({ version, project: { name: id, epsg: 26909, crsSet: true }, collars: collar(id) });
const copy = (backgroundTabs) => JSON.stringify({ ...base("A"), autosavedAt: 1000, backgroundTabs });
async function offered(m) { let found; await m.run(async () => { found = await m.s.checkAutosave(); }, 300); return found; }

test("a tab with no project in it is named and the copy set aside; the other tabs come back", async () => {
  reset();
  const saved = copy([{ name: "Lost", payload: {} }, { name: "Notes", payload: { hello: 1 } }, { name: "Good", payload: base("G") }]);
  fake.autosave = saved;
  const m = await mount();
  try {
    const found = await offered(m);
    assert.deepEqual(found.damaged, ["Lost", "Notes"]);
    assert.deepEqual(fake.kept, [saved]);
    await m.run(() => m.s.restoreAutosave(found.data), 300);
    assert.deepEqual(m.s.workspaceTabs.map((t) => t.name).slice(1), ["Good"]);
  } finally { await m.unmount(); }
});

test("a tab from a newer GeoStrix is said, and saving it asks first, without the mark GeoStrix writes", async () => {
  reset();
  fake.autosave = copy([{ name: "Future", payload: base("F", 9999) }]);
  const m = await mount();
  try {
    const found = await offered(m);
    assert.equal(found.newer, 9999);
    await m.run(() => m.s.restoreAutosave(found.data), 300);
    await m.run(() => m.s.switchToTab(m.s.workspaceTabs.find((t) => t.name === "Future").id), 300);
    assert.equal(activeTab(m).name, "Future");
    fake.log.length = 0;
    const p = await m.save();
    assert.match(fake.log.join(" "), /newer GeoStrix/);
    await answer(m, { filePath: "C:/p/F.geostrix.json" }); await p.done;
  } finally { await m.unmount(); }
});
