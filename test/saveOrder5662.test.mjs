// TASKS.csv #5662 (Codex error guidance review EG01) — a save waited for the one before it only after its text was built, so a save that failed
// to build let the next one through: with an older save still building, the newer text was written first and the older one over it.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar, answer, holeIn, activeTab } from "./helpers/saveHarness.mjs";

test("a failed middle save: the third still waits for the first, writes to the file it chose, and the newest text stands", { timeout: 120000 }, async () => {
  reset();
  const m = await mount();
  try {
    // the first save has a long text to build
    const big = Array.from({ length: 150000 }, (_, i) => ({ hole_id: "S1", from: i, to: i + 1, values: { au: i % 7, ag: i % 11 } }));
    await m.run(() => { m.s.setCollars(collar("S1")); m.s.setAssays(big); });
    let first, second, third;
    await m.run(() => { first = m.s.saveProject(); }, 0);
    await m.run(() => { m.s.setAssays([]); m.s.setCollars([{ ...collar("S2")[0], x: 1n }]); }, 0); // cannot be written as text
    await m.run(() => { second = m.s.saveProject(); }, 0);
    await m.run(() => m.s.setCollars(collar("S3")), 0);
    await m.run(() => { third = m.s.saveProject(); }, 0);
    assert.equal((await second).ok, false);
    for (let i = 0; i < 200 && !fake.pending.length; i++) await m.run(() => {}, 50);
    assert.equal(holeIn(fake.pending[0].content), "S1", "the older save writes first");
    await answer(m, { filePath: "C:/p/A.geostrix.json" });
    await first;
    for (let i = 0; i < 200 && !fake.pending.length; i++) await m.run(() => {}, 50);
    assert.deepEqual([fake.pending[0].via, fake.pending[0].filePath, holeIn(fake.pending[0].content)], ["saveFileTo", "C:/p/A.geostrix.json", "S3"]);
    await answer(m);
    assert.equal((await third).ok, true);
    assert.equal(holeIn(fake.disk.get("C:/p/A.geostrix.json")), "S3");
    assert.equal(activeTab(m).filePath, "C:/p/A.geostrix.json");
    assert.equal(m.s.activeTabDirty, false);
  } finally { await m.unmount(); }
});
