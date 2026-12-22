// TASKS.csv #5384 (Codex audit 2, A2-004) — the first save of a named project keeps its name as the title (#3611). That title was fixed before
// the write and put back over the live project when the write landed, replacing one typed meanwhile.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, answer, collar, tabOf } from "./helpers/saveHarness.mjs";

const NAME = "A sample prospect", TYPED = "My own title";
const named = async (m) => {
  await m.run(() => m.s.setCollars(collar("A")));
  await m.run(() => m.s.setProjectName(NAME));
};
const typeTitle = (m, title) => m.run(() => m.s.setProjectTitle(title));
const titleIn = (content) => JSON.parse(content).project.title;

test("a title typed while the first save is being written stays, and the next save writes it", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await named(m);
    const p = await m.save();
    await typeTitle(m, TYPED);
    const w = await answer(m, { filePath: "C:/p/one.geostrix.json" });
    assert.equal((await p.done).ok, true);
    assert.equal(titleIn(w.content), NAME, "the file holds what was there when it was asked");
    assert.equal(m.s.project.title, TYPED);
    assert.equal(m.s.project.name, "one");
    assert.equal(m.s.activeTabDirty, true, "the typed title is not in the file");
    const p2 = await m.save();
    const w2 = await answer(m);
    await p2.done;
    assert.equal(titleIn(w2.content), TYPED);
  } finally { await m.unmount(); }
});

test("nothing typed meanwhile: the name is kept as the title", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await named(m);
    const p = await m.save();
    await answer(m, { filePath: "C:/p/one.geostrix.json" });
    await p.done;
    assert.deepEqual([m.s.project.title, m.s.project.name, m.s.activeTabDirty, fake.pending.length], [NAME, "one", false, 0]);
  } finally { await m.unmount(); }
});

test("typed, then another tab shown before the write lands: the saved tab keeps the typed title, the shown one gets none", { timeout: 30000 }, async () => {
  reset();
  const m = await mount();
  try {
    await named(m);
    const a = m.s.activeTabId;
    const p = await m.save();
    await typeTitle(m, TYPED);
    await m.run(() => m.s.newWorkspaceTab());
    await answer(m, { filePath: "C:/p/one.geostrix.json" });
    await p.done;
    assert.equal(m.s.project.title, undefined);
    assert.equal(tabOf(m, a).payload.project.title, TYPED);
    await m.run(() => m.s.switchToTab(a), 80);
    assert.deepEqual([m.s.project.title, m.s.project.name, m.s.activeTabDirty], [TYPED, "one", true]);
  } finally { await m.unmount(); }
});
