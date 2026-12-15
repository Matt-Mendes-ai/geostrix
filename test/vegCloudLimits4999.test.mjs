// TASKS.csv #4999 (audit 32, GS-346) — the index dialog's thresholds changed silently at blank or boundary values: a cleared NDVI field gave a
// threshold of 0 (Number("") is 0), the allowed endpoints -1 and 1 became 0.4, and a cloud limit of 0 searched under 20 % (`|| 20`) and, had it
// been sent, `lt 0` would match nothing. Blank is the default (NDVI 0.4, cloud 20 %), the endpoints are kept, 0 % cloud is a real choice
// sent as "at most", and the NDVI used is saved with the index. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ndviLimitOf, cloudLimitOf, VEG_NDVI_MAX } from "../src/lib/spectralIndices.js";

test("NDVI: blank and text are the default; endpoints and values in range kept; outside clamped", () => {
  assert.equal(ndviLimitOf(""), VEG_NDVI_MAX);
  assert.equal(ndviLimitOf(null), VEG_NDVI_MAX);
  assert.equal(ndviLimitOf("abc"), VEG_NDVI_MAX);
  assert.equal(ndviLimitOf("-1"), -1);
  assert.equal(ndviLimitOf("1"), 1);
  assert.equal(ndviLimitOf("0"), 0);
  assert.equal(ndviLimitOf("0.25"), 0.25);
  assert.equal(ndviLimitOf("1.5"), 1);
});

test("cloud: blank is 20 %, 0 is kept, values clamped to 0-100", () => {
  assert.equal(cloudLimitOf(""), 20);
  assert.equal(cloudLimitOf(null), 20);
  assert.equal(cloudLimitOf("0"), 0);
  assert.equal(cloudLimitOf(0), 0);
  assert.equal(cloudLimitOf("35"), 35);
  assert.equal(cloudLimitOf("150"), 100);
  assert.equal(cloudLimitOf("-5"), 0);
});

test("the dialog uses them, the search keeps 0 %, and the NDVI used is saved", () => {
  const m = fs.readFileSync(new URL("../src/components/SpectralIndexModal.jsx", import.meta.url), "utf8");
  assert.match(m, /const vegMaxN = ndviLimitOf\(vegMax\);/);
  assert.match(m, /maxCloud: cloudLimitOf\(maxCloud\)/);
  assert.doesNotMatch(m, /Number\(maxCloud\) \|\| 20/);
  assert.match(m, /\.\.\.\(vegOn \? \{ vegNdviMax: vegMaxN \} : \{\}\)/);
  const f = fs.readFileSync(new URL("../src/lib/imageryFetch.js", import.meta.url), "utf8");
  assert.match(f, /"eo:cloud_cover": \{ lte: maxCloud \}/);
});
