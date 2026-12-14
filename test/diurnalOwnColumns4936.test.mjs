// TASKS.csv #4936 (Codex audit 29, GS-288) — the column picker's diurnal step took every column ending in "_dc" for its own: with rawmag, time and
// other_dc = 77, applying a base removed other_dc from the pending columns and rows, and a file's own rawmag_dc would have been overwritten. The
// step now records the column it added (dcCol), names it so it collides with nothing, and removes only that one. Synthetic rows.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { withDiurnalColumn, withoutDiurnalColumn } from "../src/lib/diurnal.js";

const pending = () => ({ columns: ["rawmag", "time", "other_dc", "rawmag_dc"], rows: [{ rawmag: 51000, time: 36000, other_dc: 77, rawmag_dc: 5 }, { rawmag: 51010, time: 36060, other_dc: 78, rawmag_dc: 6 }], valueCol: "rawmag" });

test("apply then remove: every original column and value comes back", () => {
  const p0 = pending();
  const p1 = withDiurnalColumn(p0, "rawmag", [51030, null], "note");
  assert.notEqual(p1.dcCol, "rawmag_dc"); // the file's own is not overwritten
  assert.deepEqual(p1.columns.slice(0, 4), p0.columns);
  assert.deepEqual(p1.rows.map((r) => [r.other_dc, r.rawmag_dc, r[p1.dcCol]]), [[77, 5, 51030], [78, 6, null]]);
  assert.equal(p1.valueCol, p1.dcCol);
  const p2 = withoutDiurnalColumn(p1, "rawmag");
  assert.deepEqual(p2.columns, p0.columns);
  assert.deepEqual(p2.rows, p0.rows);
  assert.equal(p2.valueCol, "rawmag");
  assert.equal(p2.dcCol, undefined);
});

test("re-applying replaces only its own column (the control)", () => {
  const p1 = withDiurnalColumn(pending(), "rawmag", [1, 2], "a");
  const p2 = withDiurnalColumn(p1, "rawmag", [3, 4], "b");
  assert.equal(p2.columns.length, 5);
  assert.deepEqual(p2.rows.map((r) => r[p2.dcCol]), [3, 4]);
  // a file with no _dc column of its own still gets "<raw>_dc"
  assert.equal(withDiurnalColumn({ columns: ["tmi", "time"], rows: [{ tmi: 1, time: 0 }], valueCol: "tmi" }, "tmi", [2], "").dcCol, "tmi_dc");
});

test("wired: the box adds and removes through them, and lists every original column as a raw reading", () => {
  const box = readFileSync(new URL("../src/components/DiurnalCorrectionBox.jsx", import.meta.url), "utf8");
  assert.match(box, /withDiurnalColumn\(p, nextRaw, res\.corrected, /);
  assert.match(box, /withoutDiurnalColumn\(p, nextRaw\)/);
  assert.doesNotMatch(box, /_dc\$\//);
});
