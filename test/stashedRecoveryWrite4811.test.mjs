import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar, writeParts } from "./helpers/saveHarness.mjs";
import { PROJECT_VERSION } from "../src/lib/projectFields.js";

const OLD = JSON.stringify({ version: PROJECT_VERSION, project: { name: "A" }, collars: collar("a"), activeDirty: true, backgroundTabs: [] });
const holes = () => { const c = JSON.parse(fake.autosave); return [c.collars[0]?.hole_id, ...c.backgroundTabs.map((t) => t.payload.collars[0]?.hole_id)].sort(); };

test("the tick that moves the recovered work also writes both", { timeout: 60000 }, async () => {
  for (const viaParts of [false, true]) {
    reset();
    if (viaParts) globalThis.window.desktop.autosaveWriteParts = writeParts;
    fake.autosave = OLD;
    const m = await mount();
    try {
      await m.run(async () => { await m.s.checkAutosave(); }, 300);
      await m.run(() => m.s.setCollars(collar("new")));
      await m.tick(600); // one interval
      assert.equal(m.s.workspaceTabs.length, 2);
      assert.deepEqual(holes(), ["a", "new"], `both after one tick (parts: ${viaParts})`);
      assert.equal(fake.clears, 0);
    } finally { await m.unmount(); }
  }
});

test("if that write fails the old copy stays, and the next tick writes both", { timeout: 60000 }, async () => {
  reset();
  fake.autosave = OLD;
  const m = await mount();
  try {
    await m.run(async () => { await m.s.checkAutosave(); }, 300);
    await m.run(() => m.s.setCollars(collar("new")));
    fake.failWrites = 1;
    await m.tick(600);
    assert.equal(fake.autosave, OLD);
    await m.tick(600);
    assert.deepEqual(holes(), ["a", "new"]);
  } finally { await m.unmount(); }
});
