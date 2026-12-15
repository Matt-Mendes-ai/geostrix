import test from "node:test";
import assert from "node:assert/strict";

// the browser build: no desktop bridge, the copy is in localStorage
const store = new Map();
let full = false;
globalThis.window = globalThis;
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { if (full) throw Object.assign(new Error("The quota has been exceeded."), { name: "QuotaExceededError" }); store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};
const { readRecovery } = await import("../src/lib/recoveryRead.js");
const COPY = "geox-autosave";
const reset = (text) => { store.clear(); full = false; store.set(COPY, text); };

test("a copy that cannot be parsed is kept under another key, and the banner names it", async () => {
  reset("{\"collars\": [");
  const found = await readRecovery();
  assert.ok(found.unreadable, "offered as unreadable, not silently gone");
  const key = [...store.keys()].find((k) => found.unreadable.includes(k));
  assert.equal(store.get(key), "{\"collars\": [");
  assert.equal(store.has(COPY), false, "moved aside, so autosave can write again");
});

test("storage too full for a second copy: the only one stays where it is", async () => {
  reset("not json");
  full = true;
  const found = await readRecovery();
  assert.ok(found.unread, "said, and autosave stays off");
  assert.equal(store.get(COPY), "not json");
});

test("a damaged copy is kept as it was before it is offered; with no room it is not offered", async () => {
  const damaged = JSON.stringify({ version: 34, project: { name: "A" }, collars: "broken", survey: [] });
  reset(damaged);
  const found = await readRecovery();
  assert.ok(found.data && found.damaged.length);
  assert.equal(store.get([...store.keys()].find((k) => found.kept.includes(k))), damaged);
  assert.equal(store.get(COPY), damaged);
  reset(damaged);
  full = true;
  assert.ok((await readRecovery()).unread);
  assert.equal(store.get(COPY), damaged);
});

test("no copy: nothing said, nothing written", async () => {
  store.clear();
  assert.equal(await readRecovery(), null);
  assert.equal(store.size, 0);
});
