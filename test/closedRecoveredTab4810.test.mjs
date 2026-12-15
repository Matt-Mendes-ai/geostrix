import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar } from "./helpers/saveHarness.mjs";
import { PROJECT_VERSION } from "../src/lib/projectFields.js";

const copyOf = (dirty, tabs) => JSON.stringify({ version: PROJECT_VERSION, project: { name: "A" }, collars: collar("a"), activeDirty: dirty,
  backgroundTabs: tabs.map((n) => ({ name: n, payload: { version: PROJECT_VERSION, project: { name: n }, collars: collar(n) } })) });
const offered = async (m) => { let r; await m.run(async () => { r = await m.s.checkAutosave(); }, 300); return r; };
const tabNamed = (m, n) => m.s.workspaceTabs.find((t) => t.name === n);
const names = () => (fake.autosave ? JSON.parse(fake.autosave).backgroundTabs.map((t) => t.name) : null);

async function restored(text) {
  reset();
  fake.autosave = text;
  const m = await mount();
  const found = await offered(m);
  await m.run(() => m.s.restoreAutosave(found.data), 300);
  return m;
}

test("closing the only unsaved recovered tab drops the copy at the next tick", { timeout: 60000 }, async () => {
  const m = await restored(copyOf(false, ["C"]));
  try {
    await m.run(() => m.s.closeWorkspaceTab(tabNamed(m, "C").id), 300);
    assert.equal(m.s.workspaceTabs.length, 1);
    await m.tick(400);
    assert.equal(fake.autosave, null);
    assert.equal((await offered(m)), null, "nothing to offer");
  } finally { await m.unmount(); }
});

test("closing one of two leaves the other in the copy", { timeout: 60000 }, async () => {
  const m = await restored(copyOf(false, ["C", "D"]));
  try {
    await m.run(() => m.s.closeWorkspaceTab(tabNamed(m, "C").id), 300);
    await m.tick(400);
    assert.deepEqual(names(), ["D"]);
  } finally { await m.unmount(); }
});

test("restored and left alone, the unsaved work stays in the copy", { timeout: 60000 }, async () => {
  const m = await restored(copyOf(false, ["C"]));
  try {
    await m.tick(400);
    assert.deepEqual(names(), ["C"]);
    assert.equal(fake.clears, 0);
  } finally { await m.unmount(); }
});

test("a copy not answered yet is never dropped by a tick", { timeout: 60000 }, async () => {
  reset();
  fake.autosave = copyOf(false, ["C"]);
  const m = await mount();
  try {
    await offered(m);
    await m.tick(300); await m.tick(300);
    assert.equal(fake.clears, 0);
    assert.ok(fake.autosave);
  } finally { await m.unmount(); }
});
