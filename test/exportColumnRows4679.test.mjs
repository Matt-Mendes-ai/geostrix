// TASKS.csv #4679 — a big table read as columns (#611) gives rows whose fields are getters on a shared prototype: Object.keys of a row is
// empty, and toExportCsv built its header from Object.keys, so such rows exported as a lone line end. No export receives them today (the
// Geochem dialogs copy rows field by field before storing or exporting); the writer now reads them anyway. Synthetic values only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTableColumns, toExportCsv } from "../src/lib/tabular.js";

const text = "hole_id,from,to,Au_ppm,note\n" + Array.from({ length: 500 }, (_, i) => `DH-23-${String(i % 7).padStart(3, "0")},${i},${i + 1},${(i % 13) / 4},"n, ${i}"`).join("\n") + "\n";

test("two column-backed rows export with their header and values", () => {
  const { rows, headers } = parseTableColumns(text, {});
  assert.equal(Object.keys(rows[0]).length, 0, "the rows really are column views");
  const csv = toExportCsv(rows.slice(0, 2));
  assert.deepEqual(csv.split("\r\n"), [headers.join(","), 'DH-23-000,0,1,0,"n, 0"', 'DH-23-001,1,2,0.25,"n, 1"']);
});

test("the whole table exports as the same text plain rows give", () => {
  const { rows, headers } = parseTableColumns(text, {});
  const plain = rows.map((r) => Object.fromEntries(headers.map((h) => [h, r[h]])));
  assert.equal(toExportCsv(rows), toExportCsv(plain));
  assert.equal(toExportCsv(rows).split("\r\n").length, 501);
});

test("plain rows and mixed key sets are unchanged", () => {
  assert.equal(toExportCsv([{ a: 1 }, { b: 2 }]), "a,b\r\n1,\r\n,2");
  class Row { constructor() { this.x = 1; } get hidden() { return 9; } }
  assert.equal(toExportCsv([new Row()]), "x\r\n1", "a class's own fields only, as before");
});
