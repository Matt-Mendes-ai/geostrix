// TASKS.csv #5436 — unfinished work on screen is asked about (Keep editing / Don't save) before another project is shown; what holds none is
// cleared without a word, and only once every question was answered.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.window ??= {}; // askChoice asks only where there is a window
const { addDraft, leaveProjectWindows } = await import("../src/lib/leaveGuard.js");
const { registerConfirmHost } = await import("../src/lib/confirmDialog.js");

const asked = [];
let answer = "keep";
registerConfirmHost((req) => { asked.push(req.message); req.resolve(answer); });
const draft = (work) => { const d = { cleared: 0 }; d.off = addDraft({ current: { work, discard: () => { d.cleared++; } } }); return d; };

test("one question names all the work: Keep editing clears nothing; Don't save goes on and clears all", async () => {
  const empty = draft(null), line = draft("Interpretation line"), form = draft("Planned hole");
  answer = "keep";
  assert.equal(await leaveProjectWindows(), false);
  assert.deepEqual([asked.length, empty.cleared, line.cleared, form.cleared], [1, 0, 0, 0]);
  asked.length = 0; answer = "discard";
  assert.equal(await leaveProjectWindows(), true);
  assert.deepEqual([asked.length, empty.cleared, line.cleared, form.cleared], [1, 1, 1, 1]);
  assert.match(asked[0], /^Interpretation line · Planned hole: /);
  for (const d of [empty, line, form]) d.off();
});

test("Escape keeps editing, and nothing is asked when there is no work", async () => {
  const line = draft("Level plan");
  answer = null; asked.length = 0;
  assert.equal(await leaveProjectWindows(), false);
  line.off();
  const empty = draft("");
  asked.length = 0;
  assert.equal(await leaveProjectWindows(), true);
  assert.deepEqual([asked.length, empty.cleared], [0, 1]);
  empty.off();
});
