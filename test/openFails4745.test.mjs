// TASKS.csv #4745 (audit GS-117) — through the real store: a project whose fields could not be built had already changed the tabs, leaving a tab
// with nothing in it (or an active id naming no tab), and the corrected file at that path was "already open".
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar } from "./helpers/saveHarness.mjs";

const body = (name, extra) => ({ project: { name }, collars: collar(name), ...extra });
const file = (name, extra) => ({ ok: true, filePath: "C:/p/x.geostrix.json", name: "x.geostrix.json", content: JSON.stringify(body(name, extra)) });
const BAD = { layers: { geophys_pts: { __compactRows: 1, n: 1, base: [0, 0], cols: {}, text: {}, extras: null } } }; // no check looks there (an empty block model entry is left out since #6005)
const shape = (m) => ({ tabs: m.s.workspaceTabs.map((t) => [t.id, t.filePath || null]), active: m.s.activeTabId, dirty: m.s.activeTabDirty, hole: m.s.collars[0]?.hole_id });

for (const busy of [false, true]) {
  test(`a file that cannot be built changes nothing, and the corrected file opens (${busy ? "beside unsaved work" : "fresh"})`, { timeout: 30000 }, async () => {
    reset();
    const m = await mount();
    try {
      if (busy) await m.run(() => m.s.setCollars(collar("A")));
      const before = shape(m);
      let r; await m.run(async () => { r = await m.s.openProject(file("X", BAD)); }, 300);
      assert.equal(r.ok, false); assert.ok(r.error);
      assert.deepEqual(shape(m), before);
      await m.run(async () => { r = await m.s.openProject(file("X", {})); }, 300);
      assert.deepEqual([r.ok, !!r.alreadyOpen, m.s.collars[0]?.hole_id], [true, false, "X"]);
      assert.ok(m.s.workspaceTabs.some((t) => t.id === m.s.activeTabId));
    } finally { await m.unmount(); }
  });
}

test("a recovered tab that cannot be built is not switched to, and the shown project stays", { timeout: 30000 }, async () => {
  reset(); fake.autosave = JSON.stringify({ ...body("Front"), backgroundTabs: [{ name: "Broken", payload: body("B", BAD) }] });
  const m = await mount();
  try {
    let found; await m.run(async () => { found = await m.s.checkAutosave(); }, 300);
    await m.run(() => m.s.restoreAutosave(found.data), 200);
    const before = shape(m);
    await m.run(() => m.s.switchToTab(m.s.workspaceTabs.find((t) => t.name === "Broken").id), 300);
    assert.deepEqual(shape(m), before);
    let r; await m.run(() => { r = m.s.closeWorkspaceTab(m.s.activeTabId); }, 300); await r;
    assert.ok(m.s.workspaceTabs.some((t) => t.id === m.s.activeTabId), "closing beside it does not leave a dangling tab");
  } finally { await m.unmount(); }
});

test("a recovery copy that cannot be built stays on disk", { timeout: 30000 }, async () => {
  reset(); const text = JSON.stringify(body("Front", BAD)); fake.autosave = text;
  const m = await mount();
  try {
    let found; await m.run(async () => { found = await m.s.checkAutosave(); }, 300);
    if (found?.data) await m.run(() => { try { m.s.restoreAutosave(found.data); } catch { /* said by the app */ } }, 200);
    await m.run(() => m.s.setCollars(collar("mine")));
    await m.tick(250);
    assert.ok(fake.autosave === text || fake.kept.includes(text), "the copy is not lost");
    assert.equal(m.s.collars[0].hole_id, "mine");
  } finally { await m.unmount(); }
});
