// TASKS.csv #5632 (Codex recovery review R06) — the open project, saved but older in the recovery copy than its file on disk, came back without a
// word, shown as saved, when another tab had unsaved work. Every tab with a file is asked about, and such a tab is not shown as saved.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar, activeTab } from "./helpers/saveHarness.mjs";

const at = 1_000_000, FILE = "C:/p/a.geostrix.json";
const base = (id) => ({ version: 36, project: { name: id, epsg: 26909, crsSet: true }, collars: collar(id) });
async function restored(fileTime, activeDirty) {
  reset();
  const asked = [];
  window.desktop.projectFileTimes = async (files) => { asked.push(...files); return files.map(() => fileTime); };
  fake.autosave = JSON.stringify({ ...base("OLD"), activeFilePath: FILE, activeDirty, autosavedAt: at, backgroundTabs: [{ name: "Other", payload: base("O") }] });
  const m = await mount();
  try {
    let found;
    await m.run(async () => { found = await m.s.checkAutosave(); }, 300);
    await m.run(() => m.s.restoreAutosave(found.data), 300);
    return { asked, newer: found.savedNewer, hole: m.s.collars[0].hole_id, unsaved: m.s.activeTabDirty, file: activeTab(m).filePath };
  } finally { await m.unmount(); delete window.desktop.projectFileTimes; }
}

test("a saved open tab whose file is newer: the file is offered, and the old copy is not shown as saved", async () => {
  const r = await restored(at + 60000, false);
  assert.deepEqual([r.asked, r.newer], [[FILE], [FILE]]);
  assert.deepEqual([r.hole, r.unsaved, r.file], ["OLD", true, FILE]);
});

test("its file not newer: it comes back saved, as before; an unsaved one stays unsaved", async () => {
  const same = await restored(at - 1, false);
  assert.deepEqual([same.newer, same.unsaved], [undefined, false]);
  const dirty = await restored(at + 60000, true);
  assert.deepEqual([dirty.newer, dirty.unsaved], [[FILE], true]);
});
