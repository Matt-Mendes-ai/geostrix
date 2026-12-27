// TASKS.csv #5465 — a change of language re-mounts the app: a typed planned hole went with it without a word, and so did the surfaces of a model run
// still going (or waiting for its own project), which write into the view that is gone.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mayRemount, addDraft } from "../src/lib/leaveGuard.js";
import { registerConfirmHost } from "../src/lib/confirmDialog.js";
import { createProjectJobs, landed } from "../src/lib/projectJobs.js";

globalThis.window = globalThis;
const asked = [];
let answer = null;
registerConfirmHost((req) => { asked.push(req); req.resolve(answer); });
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const tasks = (names) => { const t = { dropped: 0, running: () => names, drop: () => t.dropped++ }; return t; };

test("nothing unfinished: the language changes without a question, and files waiting to be imported are not dropped", async () => {
  const off = addDraft({ current: { work: null, discard: () => assert.fail("discarded") } });
  const jobs = tasks([]);
  assert.equal(await mayRemount(jobs), true);
  assert.equal(asked.length, 0);
  assert.equal(jobs.dropped, 0);
  off();
});

test("unfinished work and running tasks are named in one question; only Don't save lets the language change", async () => {
  let discarded = 0;
  const offs = [{ work: "Planned hole", discard: () => discarded++ }, { work: null, discard: () => discarded++ }].map((d) => addDraft({ current: d }));
  const jobs = tasks(["Stratigraphic stack", "Terrain"]);
  for (const [picked, goes] of [["keep", false], [null, false], ["discard", true]]) {
    asked.length = 0; answer = picked;
    assert.equal(await mayRemount(jobs), goes, String(picked));
    assert.equal(asked.length, 1);
    assert.equal(asked[0].message, "Planned hole · Stratigraphic stack · Terrain: not finished, and not saved.");
    assert.deepEqual(asked[0].choices.map((c) => [c.value, c.primary]), [["keep", true], ["discard", false]]);
    assert.equal(jobs.dropped, goes ? 1 : 0);
  }
  assert.equal(discarded, 0, "the re-mount discards the drafts");
  offs.forEach((off) => off());
});

test("drop() stops every task still going or waiting: nothing lands later, and only the waiting note is taken away", async () => {
  const notes = [];
  let shown = 1;
  const jobs = createProjectJobs({ activeKey: () => shown, tabOfKey: () => ({ name: "A" }), notify: (n) => notes.push(n.kind) });
  let cancelled = 0;
  const going = jobs.start({ label: "going", cancel: () => cancelled++ }), waiting = jobs.start({ label: "waiting" });
  shown = 2;
  const held = landed(waiting);
  jobs.drop();
  shown = 1;
  assert.equal(await held, false);
  assert.equal(await landed(going), false);
  assert.equal(cancelled, 1);
  assert.equal(going.signal.aborted, true);
  assert.equal(jobs.running().length, 0);
  assert.deepEqual(notes, ["held", "delivered"]);
});

test("the language list asks with the running tasks, and it is the one place that changes the language", () => {
  const app = read("src/App.jsx");
  assert.match(app, /if \(await mayRemount\(remountTasks\)\) setLanguage\(code\)/);
  assert.equal(app.split("setLanguage(code)").length, 2);
  assert.match(app, /const remountTasks = \{ running: \(\) => \[\.\.\.runningJobs\(\), .*taskProgress.*drop: \(\) => \{ dropJobs\(\); taskProgress\?\.onCancel\?\.\(\); \} \};/);
});

test("a finished run waiting for its own project leaves the status line (#5466): the note says where it is", () => {
  assert.match(read("src/modules/viewer/modellingRuns.js"), /if \(job\.isLive && !job\.isLive\(\)\) setTaskProgress\?\.\(.*\r?\n\s*if \(!\(await landed\(job\)\)\)/);
});

test("a file still being read is on the status line, under 100 %: a single one, and the last of a drop", () => {
  const p = read("src/modules/viewer/importPipelineImpl.js");
  const one = p.slice(p.indexOf("const openImportModal = "), p.indexOf("const importBrowserFile = "));
  assert.match(one, /setTaskProgress\?\.\(\{ label: reading, pct: 0, indeterminate: true \}\);\r?\n\s*parseVectorFile\(/);
  assert.match(one, /parseVectorFile\(file, \(data, err, meta\) => \{\r?\n\s*setTaskProgress\?\.\(\(cur\) => \(cur\?\.label === reading \? null : cur\)\);/);
  const m = p.match(/label: tr\("Importing files \(\{i\}\/\{n\}\): \{name\}", \{ i: doneCount, n: total, name: fileShown\(file\) \}\), pct: (.*) \}\);/);
  const pct = new Function("doneCount", "total", `return ${m[1]};`);
  for (const [done, total] of [[1, 1], [3, 3], [200, 200]]) assert.ok(pct(done, total) < 100, `${done} of ${total}: ${pct(done, total)}`);
});
