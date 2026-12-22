// TASKS.csv #5325 (data-loss review, findings 12 and 13) — a re-import that replaces rows says how many go. The replace rule itself is unchanged.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { replaceRowsByHole, replaceNote } from "../src/lib/layersImport.js";

const log = Array.from({ length: 40 }, (_, i) => ({ hole_id: "DH-1", from: i * 5, to: i * 5 + 5, value: i % 2 ? "SST" : "LST" }));

test("#5325 one corrected interval: the note says 40 rows were removed", () => {
  const r = replaceRowsByHole(log, [{ hole_id: "DH-1", from: 50, to: 55, value: "SHL" }]);
  assert.equal(r.removedRows, 40);
  assert.equal(r.rows.length, 1, "the replace rule stays");
  assert.match(replaceNote(r, "rows"), /rows removed: 40\b/);
});
test("#5325 identical and extended holes remove nothing; kept rows of the same drop are not counted", () => {
  const two = [...log, { hole_id: "DH-2", from: 0, to: 9, value: "SST" }];
  const r = replaceRowsByHole(two, [...log.map((x) => ({ ...x })), { hole_id: "DH-2", from: 0, to: 5, value: "SST" }]);
  assert.deepEqual(r.identicalHoles, ["DH-1"]);
  assert.equal(r.removedRows, 1);
  assert.equal(replaceRowsByHole(log, [{ hole_id: "DH-1", from: 200, to: 210, value: "X" }]).removedRows, 0);
  assert.equal(replaceRowsByHole(log, [{ hole_id: "DH-1", from: 0, to: 5, value: "X" }], new Set(log.slice(0, 3))).removedRows, 37);
});
test("#5325 the assay question says how many samples not in the file will go", () => {
  const src = readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.match(src, /\{n\} sample\(s\) not in it will go\./);
  assert.match(src, /changed\.reduce\(\(a, h\) => a \+ h\.stale, 0\)/);
});
