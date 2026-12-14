// TASKS.csv #4807 (audit GS-169) — Codex's case for what #4752 fixed: a copy whose shown and background tabs both worked on files that are
// open now. Each comes back without the file, and no two tabs end on one.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar } from "./helpers/saveHarness.mjs";

const A = "C:/p/A.geostrix.json", B = "C:/p/B.geostrix.json";
const file = (name) => JSON.stringify({ project: { name }, collars: collar(name) });
const open = (m, name, filePath) => m.run(async () => { await m.s.openProject({ ok: true, content: file(name), filePath }); }, 250);

for (const route of ["restore", "automatic"]) {
  test(`${route}: shown and background conflicts`, { timeout: 30000 }, async () => {
    reset();
    fake.autosave = JSON.stringify({ project: { name: "A" }, collars: collar("RA"), activeDirty: true, activeFilePath: "c:\\p\\a.geostrix.json", backgroundTabs: [{ name: "B", filePath: "c:\\P\\B.GEOSTRIX.JSON", payload: JSON.parse(file("RB")) }] });
    const m = await mount();
    try {
      let found; await m.run(async () => { found = await m.s.checkAutosave(); }, 300);
      await open(m, "A", A); await open(m, "B", B);
      if (route === "automatic") { await m.run(() => m.s.setCollars(collar("B2"))); await m.tick(300); }
      else await m.run(() => m.s.restoreAutosave(found.data), 300);
      assert.equal(m.s.workspaceTabs.length, 4);
      assert.deepEqual(m.s.workspaceTabs.map((t) => t.filePath || null), [A, B, null, null]);
    } finally { await m.unmount(); }
  });
}
