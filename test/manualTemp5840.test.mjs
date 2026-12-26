// TASKS.csv #5840 (d) — every test run left a geostrix-manual-*.cjs in the temporary folder: it was removed by a timer the process did not wait for.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { loadSite } from "../scripts/build-manual.mjs";

test("#5840 loading the manual's site leaves no temporary file", async () => {
  const site = await loadSite();
  assert.ok(site.PAGES.length);
  assert.deepEqual(fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith(`geostrix-manual-${process.pid}-`)), []);
});
