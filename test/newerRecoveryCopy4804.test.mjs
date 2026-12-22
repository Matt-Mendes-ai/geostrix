// TASKS.csv #4804 (audit GS-166) — through the real store: a project from a newer GeoStrix, edited and autosaved, was written to the recovery
// copy as this version's format, so after a restart nothing said so and Save wrote over the newer file without asking.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, answer, collar } from "./helpers/saveHarness.mjs";
import { PROJECT_VERSION } from "../src/lib/projectFields.js";

const NEWER = PROJECT_VERSION + 1;
const file = (name, version) => JSON.stringify({ version, project: { name }, collars: collar(name), futureOnly: [1] });
const open = (m, name, version) => m.run(async () => { await m.s.openProject({ ok: true, content: file(name, version), filePath: `C:/p/${name}.geostrix.json` }); }, 250);
const tabNamed = (m, re) => m.s.workspaceTabs.find((t) => re.test(t.name));
const show = (m, re) => m.run(() => m.s.switchToTab(tabNamed(m, re).id), 300);
const edit = (m, id) => m.run(() => m.s.setCollars(collar(id)));
const asked = () => fake.log.filter((s) => /newer GeoStrix: saving/.test(s)).length;
// Save of the shown tab: how often the newer-format question was put (the recovered tab's own 'save over it?' is answered Save as new)
async function asks(m) {
  fake.log.length = 0;
  let done; await m.run(() => { done = m.s.saveProject({ saveAs: true }); }, 200);
  for (let i = 0; i < 100 && !fake.pending.length; i++) await m.run(() => {}, 50);
  const n = asked();
  await answer(m, { filePath: `C:/p/saved-${Math.random().toString(36).slice(2, 7)}.geostrix.json` }); await done;
  return n;
}
// the recovery copy holds this edit: waited for, up to 20 s, not a fixed time (a busy computer took longer than 400 ms, 2026-12-22)
const copied = async (m, edited) => { for (let i = 0; i < 100; i++) { await m.tick(200); if (String(fake.autosave || "").includes(`"${edited}"`)) return; } assert.fail(`no recovery copy with ${edited}`); };
const offered = async (m) => { let r; await m.run(async () => { r = await m.s.checkAutosave(); }, 300); return r; };

test("shown and background tabs keep their format in the copy, through two recoveries", { timeout: 60000 }, async () => {
  reset();
  let m = await mount();
  try {
    await open(m, "New", NEWER); await edit(m, "n2");
    await open(m, "Old", PROJECT_VERSION); await edit(m, "o2"); // New is now a background tab, Old is shown
    await copied(m, "o2");
  } finally { await m.unmount(); }
  const copy = JSON.parse(fake.autosave);
  assert.deepEqual([copy.version, copy.newerFormat, copy.backgroundTabs.map((t) => [t.name, t.newerFormat])], [PROJECT_VERSION, 0, [["New", NEWER]]]);

  // restart, Restore into the untouched tab, and crash again
  m = await mount();
  try {
    const found = await offered(m);
    assert.equal(found.newer, NEWER, "the banner says the copy holds newer work");
    await m.run(() => m.s.restoreAutosave(found.data), 300);
    assert.equal(await asks(m), 0, "Old came from this version");
    await show(m, /New/); assert.equal(await asks(m), 1, "New asks before saving");
    await edit(m, "n3"); await copied(m, "n3");
  } finally { await m.unmount(); }

  const second = JSON.parse(fake.autosave);
  assert.equal(second.newerFormat, NEWER, "the shown tab, now New");
  m = await mount();
  try {
    const found = await offered(m);
    assert.equal(found.newer, NEWER, "the banner says the copy holds newer work");
    await m.run(() => m.s.restoreAutosave(found.data), 300);
    assert.equal(await asks(m), 1, "New asks before saving");
  } finally { await m.unmount(); }
});

test("a newer tab behind an older one: restored either way, only it asks", { timeout: 60000 }, async () => {
  for (const route of ["restore", "automatic"]) {
    reset();
    fake.autosave = JSON.stringify({ version: PROJECT_VERSION, project: { name: "Old" }, collars: collar("o"), activeDirty: true, backgroundTabs: [{ name: "New", newerFormat: NEWER, payload: JSON.parse(file("New", PROJECT_VERSION)) }] });
    const m = await mount();
    try {
      const found = await offered(m);
      assert.equal(found.newer, NEWER);
      await edit(m, "mine");
      if (route === "automatic") await m.tick(300); else await m.run(() => m.s.restoreAutosave(found.data), 300);
      await show(m, /Old/); assert.equal(await asks(m), 0, `${route}: Old`);
      await show(m, /New/); assert.equal(await asks(m), 1, `${route}: New`);
    } finally { await m.unmount(); }
  }
});
