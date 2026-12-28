// TASKS.csv #4238 (Kendal review) — the CSV door's channel pickers skipped 'Keep 1 in n' (1,008,694 points from 168,135 readings x 6 surveys); they offer it now,
// counted on every survey the import makes, and the Keep row says the points the import will make. The React route is pinned here and checked live.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // #5947
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const g = geophysicsSource();

test("#4238 the channel pickers offer Keep 1 in n, counted on readings x surveys", () => {
  assert.ok(g.includes("const thinFor = (readings, surveys = 1) => (readings > THIN_FROM_ROWS ? { thin: { total: readings, keepEvery: suggestKeepEvery(readings * Math.max(1, surveys), undefined, (layers.geophys_pts || []).length) } } : {});"));
  assert.ok(g.includes("channelRatios: ratioJobs(ch).length > 0, ...thinFor(res.data.length, ch.length + ratioJobs(ch).length) /* #4238 */"));
  assert.ok(g.includes("channelRatios: false, ...thinFor(res.data.length, ch.length) /* #4238 */"));
  assert.ok(g.includes("...thinFor(parsedRows.length, surveysOf(xyzChannels(columns, headerless))),"));
  assert.ok(g.includes('keep("thin", (n) => Math.round(p.thin.total / n) * surveysOf(p)'), "the Keep row says the points the import will make");
});
