// TASKS.csv #5467 — closing a project did not stop a sensitivity set: the job had landed with its base run, so the close did not call its cancel and
// the remaining GemPy solves ran on. Nothing could be written (the job is gone), only computing time was spent.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createProjectJobs, landed } from "../src/lib/projectJobs.js";

test("a job that landed and lost its project says so: nothing more may land", async () => {
  let shown = 1, cancelled = 0;
  const jobs = createProjectJobs({ activeKey: () => shown, tabOfKey: () => null, notify: () => {} });
  const job = jobs.start({ label: "stack" });
  assert.equal(await landed(job), true);
  job.cancel = () => cancelled++;
  jobs.projectClosed(1);
  shown = 2;
  assert.equal(cancelled, 0, "the close does not call a landed job's cancel");
  assert.ok(job.gone);
  assert.equal(await landed(job), false);
});

test("the realizations stop before the next solve once the project is gone", () => {
  const runs = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(runs, /for \(let i = 0; i < n; i\+\+\) \{\r?\n\s*if \(ac\.signal\.aborted \|\| job\.gone\) break;/);
});
