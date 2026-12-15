import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar } from "./helpers/saveHarness.mjs";
import { PROJECT_VERSION } from "../src/lib/projectFields.js";

import { readFileSync } from "node:fs";

const OLD = JSON.stringify({ version: PROJECT_VERSION, project: { name: "A" }, collars: collar("a"), activeDirty: true, backgroundTabs: [] });
const offered = async (m) => { let r; await m.run(async () => { r = await m.s.checkAutosave(); }, 300); return r; };
const clear = globalThis.window.desktop.autosaveClear;
const locked = async () => ({ ok: false, error: "EPERM: locked" });
const rejected = async () => { throw new Error("no handler"); };

for (const [what, failing] of [["answers not ok", locked], ["rejects", rejected]]) {
  test(`a delete that ${what}: discard says so, the copy stays and can be discarded again`, { timeout: 60000 }, async () => {
    reset();
    fake.autosave = OLD;
    const m = await mount();
    try {
      await offered(m);
      globalThis.window.desktop.autosaveClear = failing;
      let r; await m.run(async () => { r = await m.s.discardAutosave(); }, 200);
      assert.equal(r?.ok, false);
      assert.ok(r.error);
      await m.tick(300);
      assert.equal(fake.autosave, OLD, "nothing wrote over it");
      globalThis.window.desktop.autosaveClear = clear;
      await m.run(async () => { r = await m.s.discardAutosave(); }, 200);
      assert.equal(r.ok, true);
      assert.equal(fake.autosave, null);
    } finally { globalThis.window.desktop.autosaveClear = clear; await m.unmount(); }
  });
}

test("after a failed discard new work still gets its own copy, with the old one beside it", { timeout: 60000 }, async () => {
  reset();
  fake.autosave = OLD;
  const m = await mount();
  try {
    await offered(m);
    globalThis.window.desktop.autosaveClear = locked;
    await m.run(async () => { await m.s.discardAutosave(); }, 200);
    await m.run(() => m.s.setCollars(collar("new")));
    await m.tick(600);
    const c = JSON.parse(fake.autosave);
    assert.deepEqual([c.collars[0].hole_id, ...c.backgroundTabs.map((t) => t.payload.collars[0].hole_id)].sort(), ["a", "new"]);
  } finally { globalThis.window.desktop.autosaveClear = clear; await m.unmount(); }
});

test("the banner stays when the delete failed", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(app, /const r = await discardAutosave\(\);\n\s+if \(r\?\.ok === false\) \{ [^\n]*return; \}/);
});
