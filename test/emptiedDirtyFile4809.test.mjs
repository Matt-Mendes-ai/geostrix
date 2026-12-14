import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar } from "./helpers/saveHarness.mjs";
import { PROJECT_VERSION } from "../src/lib/projectFields.js";

const PATH = "C:/p/one.geostrix.json";
const open = (m) => m.run(async () => { await m.s.openProject({ ok: true, content: JSON.stringify({ version: PROJECT_VERSION, project: { name: "one" }, collars: collar("a") }), filePath: PATH }); }, 250);
const copy = () => fake.autosave && JSON.parse(fake.autosave);

test("deleting the last collar of an opened file is written to the recovery copy, with its file", { timeout: 60000 }, async () => {
  reset();
  const m = await mount();
  try {
    await open(m);
    await m.run(() => m.s.setCollars(collar("b"))); await m.tick(400);
    assert.equal(copy().collars[0].hole_id, "b");
    await m.run(() => {}, 700);
    await m.run(() => m.s.setCollars([])); await m.tick(400);
    assert.deepEqual([copy()?.collars, copy()?.activeDirty, copy()?.activeFilePath], [[], true, PATH]);
    assert.equal(fake.clears, 0, "the copy was never dropped");
    await m.run(() => m.s.undo(), 100); await m.tick(400);
    assert.equal(copy()?.collars[0]?.hole_id, "b", "undo of the deletion");
    // a new tab beside it: the unsaved one stays in the copy, now as a background tab
    await m.run(() => m.s.newWorkspaceTab(), 300); await m.tick(400);
    assert.equal(copy()?.backgroundTabs[0]?.payload.collars[0]?.hole_id, "b");
  } finally { await m.unmount(); }
});

test("a new project nobody touched writes and drops nothing", { timeout: 60000 }, async () => {
  reset();
  const m = await mount();
  try {
    await m.tick(200);
    await m.run(() => m.s.newWorkspaceTab(), 300); await m.tick(200);
    assert.deepEqual([fake.autosave, fake.writes, fake.clears], [null, 0, 0]);
  } finally { await m.unmount(); }
});
