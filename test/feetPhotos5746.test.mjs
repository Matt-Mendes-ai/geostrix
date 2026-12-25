// TASKS.csv #5746 — core photos named or listed in feet went in at three times their depth with nothing said. SYNTHETIC names and holes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { classifyFiles, buildFromTemplates, rowsFromTable, tableObjects, guessTableMapping, analyseIntervals, itemsOf, inMetres, pastEnd } from "../src/lib/corePhotos/records.js";
import { guessTemplate } from "../src/lib/corePhotos/names.js";
import { markIntervals } from "../src/lib/corePhotos/marks.js";
import { tableFeet, namesFeet } from "../src/lib/depthUnit.js";

const H = "DH-23-001", files = (names) => classifyFiles(names.map((rel) => ({ rel })));

test("#5746 names in feet: read, converted, and the gaps judged in metres", () => {
  const names = ["100-110ft", "110-120ft", "121-131ft"].map((d) => `${H}_${d}.jpg`), cls = files(names), g = guessTemplate(names, [H]);
  assert.equal(namesFeet(names), true);
  const out = inMetres(buildFromTemplates(cls, [g.template], { holeIds: [H] }), true);
  assert.deepEqual(itemsOf(out.rows, "r").map((i) => [i.from, i.to]), [[30.48, 33.528], [33.528, 36.576], [36.8808, 39.9288]]);
  assert.equal(analyseIntervals(out.rows).gaps.length, 0, "1 ft is no gap over 0.5 m");
  assert.equal(out.report.ok, 3);
});

test("#5746 a table in feet; metres and names that fit nothing are left as they are", () => {
  const cls = files(["a.jpg", "b.jpg"]), heads = ["Hole", "From_ft", "To_ft", "File"], rows = [[H, "10", "20", "a.jpg"], [H, "", "", "b.jpg"]], m = guessTableMapping(heads);
  assert.equal(tableFeet(heads, rows[0], [m.from, m.to]), true);
  const read = rowsFromTable(tableObjects(heads, rows, m), cls, { holeIds: [H] }), out = inMetres(read, true);
  assert.deepEqual(out.rows.map((r) => [r.from, r.to, r.status]), [[3.048, 6.096, "ok"], [null, null, "badDepth"]]);
  assert.equal(inMetres(read, false), read);
});

test("#5746 the photos that start past the end of their hole are counted", () => {
  const rows = [[0, 3], [98, 101], [100, 103], [328, 338]].map(([from, to]) => ({ hole_id: H, from, to, status: "ok" }));
  assert.equal(pastEnd([...rows, { ...rows[3], status: "badDepth" }], [{ hole_id: H, length: 100 }]), 2);
  assert.equal(pastEnd(rows, [{ hole_id: H }]), 0, "a hole with no length says nothing");
});

test("#5746 a dry and a wet photo, one set added in feet and one in metres, are one camera", () => {
  assert.equal(markIntervals([{ hole_id: H, from: 30.4800001, to: 33.528 }, { hole_id: H, from: 30.48, to: 33.528 }]).length, 1);
});

test("#5746 the dialog offers Metres / Feet and says how many are past the end", () => {
  const src = fs.readFileSync(new URL("../src/components/CorePhotosDialog.jsx", import.meta.url), "utf8");
  assert.match(src, /<DepthUnit /); assert.match(src, /tr\("Past hole end: \{n\}"/); assert.doesNotMatch(src, /Depths in metres/);
});
