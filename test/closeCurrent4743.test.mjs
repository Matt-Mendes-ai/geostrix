// TASKS.csv #4743 (audit GS-115) — through the real store: a tab closed after its question used the tab list from before the question, so what
// happened to the other tabs meanwhile (a finished job's mark, a project opened) was lost.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, answer, collar } from "./helpers/saveHarness.mjs";

let asked = [];
const hold = () => { asked = []; globalThis.__geostrixConfirm.host = (req) => asked.push(req); };
const ids = (m) => m.s.workspaceTabs.map((t) => (t.id === m.s.activeTabId ? m.s.collars[0]?.hole_id : t.payload?.collars?.[0]?.hole_id));

async function twoTabs() {
  reset();
  const m = await mount();
  await m.run(() => m.s.setCollars(collar("A")));
  const s = await m.save(); await answer(m, { filePath: "C:/p/A.geostrix.json" }); await s.done;
  let job; await m.run(() => { job = m.s.startProjectJob({ label: "Model" }); });
  await m.run(() => m.s.newWorkspaceTab(), 60);
  await m.run(() => m.s.setCollars(collar("B")));
  return { m, job };
}

for (const yes of [true, false]) {
  test(`work that reaches another tab while the question is up is kept (${yes ? "accept" : "cancel"})`, { timeout: 30000 }, async () => {
    const { m, job } = await twoTabs();
    try {
      hold();
      let p; await m.run(() => { p = m.s.closeWorkspaceTab(m.s.activeTabId); });
      assert.equal(asked.length, 1);
      let landed; await m.run(() => { landed = job.landing(); }, 60); // A's job finishes: A is marked unsaved and waits
      assert.equal(m.s.workspaceTabs[0].dirty, true);
      await m.run(() => asked[0].resolve(yes ? "discard" : "cancel"), 200); // Save / Don't save / Cancel since #5429
      await p;
      const a = m.s.workspaceTabs[0];
      assert.deepEqual(ids(m), yes ? ["A"] : ["A", "B"]);
      assert.equal(a.id === m.s.activeTabId ? m.s.activeTabDirty : a.dirty, true, "A is still marked unsaved");
      if (a.id !== m.s.activeTabId) await m.run(() => m.s.switchToTab(a.id), 200);
      await m.run(() => landed, 60);
    } finally { await m.unmount(); }
  });
}

test("the tab being closed changed while the question was up: it is asked about again", { timeout: 30000 }, async () => {
  const { m } = await twoTabs();
  try {
    hold();
    let p; await m.run(() => { p = m.s.closeWorkspaceTab(m.s.activeTabId); });
    await m.run(() => m.s.setCollars(collar("B2")));
    await m.run(() => asked[0].resolve("discard"), 200);
    assert.equal(asked.length, 2, "asked about what changed");
    await m.run(() => asked[1].resolve("cancel"), 200);
    await p;
    assert.deepEqual(ids(m), ["A", "B2"]);
  } finally { await m.unmount(); }
});

// TASKS.csv #5435 — another project shown while the question is up takes it down: a later "yes" closes nothing
test("a tab added while the close question is up takes the question down; nothing is closed", { timeout: 30000 }, async () => {
  const { m } = await twoTabs();
  try {
    hold();
    let p; await m.run(() => { p = m.s.closeWorkspaceTab(m.s.activeTabId); });
    await m.run(() => m.s.newWorkspaceTab(), 200);
    await m.run(() => asked[0].resolve("discard"), 200);
    await p;
    assert.deepEqual(ids(m), ["A", "B", undefined]);
  } finally { await m.unmount(); }
});
