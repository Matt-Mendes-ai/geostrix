// TASKS.csv #4642 (review of side1-4639) — a recovery copy that could not be READ (antivirus or a lock at launch), or an unreadable one that
// could not be moved aside, was treated as "no copy": no banner, and the next autosave wrote over it. A check that failed altogether left
// autosave off without a word.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, fake, reset, collar } from "./helpers/saveHarness.mjs";

const statuses = [];
globalThis.dispatchEvent = (e) => { if (e.type === "geostrix:autosaved") statuses.push(e.detail); return true; };
const desktop = globalThis.window.desktop;
const COPY = JSON.stringify({ project: { name: "Earlier" }, collars: collar("OLD") });

async function launch({ copy = COPY, read, quarantine }) {
  reset(); statuses.length = 0; fake.autosave = copy;
  const real = { autosaveRead: desktop.autosaveRead, autosaveQuarantine: desktop.autosaveQuarantine };
  if (read) desktop.autosaveRead = read;
  if (quarantine) desktop.autosaveQuarantine = quarantine;
  const m = await mount();
  let found; await m.run(async () => { found = await m.s.checkAutosave(); }, 200);
  await m.run(() => m.s.setCollars(collar("NEW")));
  await m.tick(200);
  return { m, found, done: async () => { Object.assign(desktop, real); await m.unmount(); } };
}

for (const [what, how] of [
  ["the read reports an error", { read: async () => ({ ok: false, error: "EBUSY: resource busy or locked" }) }],
  ["the unreadable copy cannot be moved aside", { copy: "{not json", quarantine: async () => ({ ok: false, error: "EPERM: operation not permitted" }) }],
  ["a damaged copy's original cannot be kept aside", { copy: JSON.stringify({ project: { name: "Earlier" }, collars: {} }), quarantine: async () => ({ ok: false, error: "EPERM: operation not permitted" }) }],
  ["the check itself fails", { read: async () => { throw new Error("could not load"); } }],
]) {
  test(`${what}: the copy is left as it is, and the status says autosave failed`, { timeout: 30000 }, async () => {
    const { m, found, done } = await launch(how);
    try {
      assert.equal(found, null, "no banner offering what was not read");
      assert.equal(fake.autosave, how.copy ?? COPY, "not written over");
      assert.equal(fake.clears, 0);
      assert.equal(statuses.length, 1);
      assert.equal(statuses[0].failed, true); assert.equal(statuses[0].at, null);
      assert.match(statuses[0].error, /EBUSY|EPERM|could not load/);
    } finally { await done(); }
  });
}

test("no copy at all: nothing is said and autosave runs", { timeout: 30000 }, async () => {
  const { found, done } = await launch({ copy: null });
  try {
    assert.equal(found, null);
    assert.match(fake.autosave || "", /"NEW"/);
    assert.ok(statuses.every((s) => !s.failed));
  } finally { await done(); }
});
