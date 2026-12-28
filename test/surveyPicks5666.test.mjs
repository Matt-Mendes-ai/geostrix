// TASKS.csv #5665, #5666 — several survey files at once: a read failure named the first file instead of its own, and of several GOCAD .vs files (or a .vs
// beside .xyz files) only one was taken, the others dropped without a word. Made-up file names.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { surveyDoors, queuePick, nextPick, waitingNames, readEach } from "../src/lib/surveyPicks.js";
import { readFailure } from "../src/lib/importErrors.js";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // #5947

const f = (name) => ({ name });
const geo = geophysicsSource();

test("#5665 only the file that failed is named, and that nothing was imported", async () => {
  const files = [f("good.xyz"), f("unreadable.xyz"), f("other.xyz")];
  const r = await readEach(files, async (x) => { if (x.name === "unreadable.xyz") throw new Error("NotReadable"); return x.name.length; });
  assert.deepEqual(r.values, [8, undefined, 9]);
  assert.deepEqual(r.failed.map((x) => [x.file.name, x.error.message]), [["unreadable.xyz", "NotReadable"]]);
  const said = readFailure(r.failed);
  assert.match(said.text, /unreadable\.xyz.*Nothing was imported/);
  assert.doesNotMatch(said.text, /good\.xyz|other\.xyz/);
  assert.match(geo, /await readEach\(files, async \(f\) => \[f\.name, roverDate\(/);
  assert.doesNotMatch(geo, /Promise\.all\(files\.map\(async \(f\) => \[f\.name, roverDate/);
});

test("#5666 every file has a door: each .dfn + .dat pair, each .vs, and the rest", () => {
  const files = ["one.vs", "a.dfn", "extra.xyz", "two.VS", "b.dat", "a.dat", "b.dfn", "gps.txt"].map(f), d = surveyDoors(files);
  assert.deepEqual(d.pairs.map((p) => [p.dfn.name, p.dat.name]), [["a.dfn", "a.dat"], ["b.dfn", "b.dat"]]);
  assert.deepEqual(d.vsets.map((x) => x.name), ["one.vs", "two.VS"]);
  assert.deepEqual(d.rest.map((x) => x.name), ["extra.xyz", "gps.txt"]);
  assert.equal(d.pairs.length * 2 + d.vsets.length + d.rest.length, files.length);
});

test("#5666 the files of one choice open one after the other; a new choice replaces them", () => {
  const pick = {}, one = { fileName: "one.vs", pick }, two = { fileName: "two.vs", pick }, xyz = { fileName: "a.xyz", pick, batch: { files: [f("a.xyz"), f("b.xyz")] } };
  let p = queuePick(queuePick(queuePick(null, one), two), xyz);
  assert.equal(p.fileName, "one.vs");
  assert.deepEqual(waitingNames(p), ["two.vs", "a.xyz", "b.xyz"]);
  p = { ...p, xCol: "X" }; // the picker's own edits keep the queue
  p = nextPick(p); assert.equal(p.fileName, "two.vs"); assert.equal(p.xCol, undefined);
  p = nextPick(p); assert.equal(p.fileName, "a.xyz"); assert.deepEqual(waitingNames(p), []);
  assert.equal(nextPick(p), null);
  assert.equal(queuePick(queuePick(one, two), { fileName: "new.vs", pick: {} }).waiting, undefined);
  assert.equal(queuePick({ fileName: "old" }, { fileName: "new" }).fileName, "new", "no choice known: replaced, as before");
});

test("#5666 the picker's doors: every opener queues, import and Cancel go to the next, a drop takes every .vs and pair", () => {
  assert.doesNotMatch(geo, /all\.find\(\(f\) => \/\\\.vs\$|files\.find\(\(f\) => \/\\\.vs\$/);
  assert.equal((geo.match(/openPick\(pick, \{/g) || []).length, 7, "the seven places that open the picker");
  assert.equal((geo.match(/setXyzPending\(nextPick\)/g) || []).length, 2, "after an import and after Cancel");
  assert.match(geo, /setXyzPending\(\(q\) => q \|\| nextPick\(xyzPending\)\)/, "after a batch");
});
