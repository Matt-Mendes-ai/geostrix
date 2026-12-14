// TASKS.csv #4746 (audit GS-118) — through the real store: a recovery copy from a newer GeoStrix that was moved into its own tab automatically
// saved without the newer-format question, dropping what the newer one added.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, answer, collar } from "./helpers/saveHarness.mjs";

const copy = (version) => JSON.stringify({ version, project: { name: "Later" }, collars: collar("R"), somethingNew: [1], backgroundTabs: [{ name: "Behind", payload: { project: { name: "Behind" }, collars: collar("BG") } }] });
const asked = () => fake.log.filter((s) => /newer GeoStrix/.test(s)).length;

for (const [version, want] of [[99, 1], [1, 0]]) {
  for (const route of ["automatic", "beside open work"]) {
    test(`format ${version} recovered ${route}: ${want ? "each tab asks before saving" : "no question"}`, { timeout: 30000 }, async () => {
      reset(); fake.autosave = copy(version);
      const m = await mount();
      try {
        let found; await m.run(async () => { found = await m.s.checkAutosave(); }, 300);
        await m.run(() => m.s.setCollars(collar("mine")));
        if (route === "automatic") await m.tick(250); else await m.run(() => m.s.restoreAutosave(found.data), 200);
        for (const name of ["Recovered: Later", "Behind"]) {
          await m.run(() => m.s.switchToTab(m.s.workspaceTabs.find((t) => t.name === name).id), 300);
          fake.log.length = 0;
          const s = await m.save();
          assert.equal(asked(), want, name);
          await answer(m, { filePath: `C:/p/${name.slice(-5)}.geostrix.json` }); await s.done;
        }
      } finally { await m.unmount(); }
    });
  }
}

test("declining writes nothing", { timeout: 30000 }, async () => {
  reset(); fake.autosave = copy(99);
  const m = await mount();
  const yes = globalThis.__geostrixConfirm.host;
  try {
    await m.run(async () => { await m.s.checkAutosave(); }, 300);
    await m.run(() => m.s.setCollars(collar("mine")));
    await m.tick(250);
    await m.run(() => m.s.switchToTab(m.s.workspaceTabs.find((t) => t.name === "Recovered: Later").id), 300);
    globalThis.__geostrixConfirm.host = (req) => req.resolve(false);
    const s = await m.save();
    assert.equal(fake.pending.length, 0); assert.equal((await s.done).ok, false);
  } finally { globalThis.__geostrixConfirm.host = yes; await m.unmount(); }
});
