// TASKS.csv #4642 / #4645 / #4646 (audit GS-22, GS-25, GS-26) — through the real store: the recovery copy of a crashed session lasts until
// it is restored or discarded; a copy that cannot be read, or only in part, is kept aside and said; a failed recovery write is retried and said.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, answer, collar, writeParts, wait } from "./helpers/saveHarness.mjs";

const copyOf = (extra = {}) => JSON.stringify({ project: { name: "Crashed" }, collars: collar("R"), autosavedAt: 1, ...extra });
const check = async (m) => { let r; await m.run(async () => { r = await m.s.checkAutosave(); }, 200); return r; };
const saveAs = async (m, file) => { const p = await m.save(); await answer(m, { filePath: file }); await p.done; };
const statuses = [];
globalThis.addEventListener = globalThis.addEventListener || (() => {});
globalThis.dispatchEvent = (e) => { if (e.type === "geostrix:autosaved") statuses.push(e.detail); return true; };

test("saving other work while the recovery question waits keeps the copy, over a restart", { timeout: 30000 }, async () => {
  reset(); fake.autosave = copyOf();
  const m = await mount();
  try {
    assert.equal((await check(m)).projectName, "Crashed");
    await m.run(() => m.s.setCollars(collar("new")));
    await saveAs(m, "C:/p/new.geostrix.json");
    assert.equal(m.s.activeTabDirty, false); assert.equal(fake.clears, 0, "the copy is another session's work");
  } finally { await m.unmount(); }
  const m2 = await mount();
  try { assert.equal((await check(m2)).projectName, "Crashed"); } finally { await m2.unmount(); }
});

test("closing the last tab, or saving while the copy is still being read, keeps it", { timeout: 30000 }, async () => {
  reset(); fake.autosave = copyOf();
  let open; fake.readGate = new Promise((r) => { open = r; });
  const m = await mount();
  try {
    let reading; await m.run(() => { reading = m.s.checkAutosave().then((r) => ({ r })); });
    await m.run(() => m.s.setCollars(collar("new")));
    await saveAs(m, "C:/p/new.geostrix.json");
    assert.equal(fake.clears, 0, "not read yet");
    await m.run(async () => { open(); await reading; }, 200);
    await m.run(() => m.s.setCollars(collar("newer")));
    await m.run(() => m.s.closeWorkspaceTab(m.s.activeTabId), 100);
    assert.equal(fake.clears, 0); assert.match(fake.autosave, /Crashed/);
    await m.run(() => m.s.discardAutosave());
    assert.equal(fake.autosave, null, "Discard still deletes it");
  } finally { await m.unmount(); }
});

for (const [what, text] of [["an empty object", "{}"], ["a list", "[1]"], ["cut off", "{\"project\": {"], ["not a project", "{\"name\": \"x\"}"]]) {
  test(`a copy that is ${what} is kept aside and said, not written over`, { timeout: 30000 }, async () => {
    reset(); fake.autosave = text;
    const m = await mount();
    try {
      const r = await check(m);
      assert.match(r?.unreadable || "", /unreadable/); assert.deepEqual(fake.kept, [text]);
    } finally { await m.unmount(); }
  });
}

test("parts that cannot be read are named for every tab, and the original is kept before anything writes over it", { timeout: 30000 }, async () => {
  reset();
  const text = copyOf({ collars: "H1,1,2", backgroundTabs: [{ name: "Other", payload: { project: { name: "Other" }, survey: 7 } }, { name: "Broken", payload: "junk" }] });
  fake.autosave = text;
  const m = await mount();
  try {
    const r = await check(m);
    assert.deepEqual(r.damaged, ["collars", "Other: survey", "Broken"]); assert.match(r.kept, /unreadable/);
    assert.deepEqual(fake.kept, [text]); assert.equal(fake.autosave, text, "still there to restore from");
    await m.run(() => m.s.restoreAutosave(r.data), 100);
    assert.deepEqual(m.s.collars, []); assert.equal(m.s.workspaceTabs.length, 2, "the unreadable tab is left out");
  } finally { await m.unmount(); }
});

test("an older copy that only lacks newer parts is offered as it is", { timeout: 30000 }, async () => {
  reset(); fake.autosave = copyOf();
  const m = await mount();
  try {
    const r = await check(m);
    assert.equal(r.damaged, undefined); assert.deepEqual(fake.kept, []);
  } finally { await m.unmount(); }
});

test("a failed recovery write is said, tried again without an edit, and not a third time", { timeout: 30000 }, async () => {
  reset(); statuses.length = 0;
  const m = await mount();
  try {
    await m.run(() => m.s.setCollars(collar("A")));
    fake.failWrites = 1;
    await m.tick();
    assert.equal(fake.autosave, null); assert.equal(statuses.at(-1)?.failed, true, "the status line says so");
    await m.tick();
    assert.match(fake.autosave, /"A"/); assert.ok(statuses.at(-1).at > 0 && !statuses.at(-1).failed);
    await m.tick();
    assert.equal(fake.writes, 2);
  } finally { await m.unmount(); }
});

test("after a save dropped the copy, the next change is written at the next tick (desktop parts)", { timeout: 30000 }, async () => {
  reset(); globalThis.window.desktop.autosaveWriteParts = writeParts;
  const m = await mount();
  try {
    await m.run(() => m.s.setCollars(collar("A")));
    await m.tick();
    assert.match(fake.autosave, /"A"/);
    await saveAs(m, "C:/p/one.geostrix.json");
    assert.equal(fake.autosave, null);
    await m.run(() => m.s.setCollars(collar("B")));
    await m.tick();
    assert.match(fake.autosave || "", /"B"/);
  } finally { delete globalThis.window.desktop.autosaveWriteParts; await m.unmount(); }
});
