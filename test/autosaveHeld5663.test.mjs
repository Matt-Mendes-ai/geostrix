// TASKS.csv #5663 (Codex error guidance review EG02) — when the recovery copy could not be read, autosave stayed off for the session, but the
// warning lived in <App>, which a change of language mounts again: it went, and nothing said the work was not being copied.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mount, fake, reset, collar } from "./helpers/saveHarness.mjs";

test("a copy that could not be read: the store holds the reason, through edits and ticks, and the copy is not written over", { timeout: 60000 }, async () => {
  reset();
  const copy = JSON.stringify({ project: { name: "Earlier" }, collars: collar("OLD") });
  fake.autosave = copy;
  const real = globalThis.window.desktop.autosaveRead;
  globalThis.window.desktop.autosaveRead = async () => ({ ok: false, error: "Access denied" });
  const m = await mount();
  try {
    assert.equal(m.s.autosaveHeld, null);
    await m.run(() => m.s.checkAutosave(), 200);
    for (const id of ["A", "B"]) { await m.run(() => m.s.setCollars(collar(id))); await m.tick(200); }
    assert.match(m.s.autosaveHeld.unread, /until restart.*Access denied/);
    assert.deepEqual([fake.autosave, fake.writes, fake.clears], [copy, 0, 0]);
  } finally { globalThis.window.desktop.autosaveRead = real; await m.unmount(); }
});

// <App> is mounted again on a language change, under the store: what it shows of a held autosave has to come from the store
test("the status beside the project name reads the store's reason", () => {
  const app = fs.readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  const bar = app.slice(app.indexOf("function StatusBar("));
  assert.match(bar, /autosaveHeld[^\n]*\} = useStore\(\);/);
  assert.match(bar, /\{\(autosaveHeld \|\| autosaveError != null\) && <span role="status" data-autosave-failed=""/);
  // the words are put at drawing time, so they follow the language chosen after the copy was read
  assert.match(bar, /\{autosaveHeld \? tr\("Autosave paused"\) : tr\("Autosave failed"\)\}/);
});
