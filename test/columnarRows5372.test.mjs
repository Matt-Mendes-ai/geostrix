// TASKS.csv #5372 — a large long file on the hand-mapped route lost every row whose unit it converted: a column-backed row copied with '{ ...r }'
// keeps no field. Synthetic rows through the real column reader.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseTableColumns } from "../src/lib/tabular.js";
import { longRowsInOneUnit, pickNotes } from "../src/lib/longAssays.js";

const HEADERS = ["Drill Hole", "from", "to", "element", "value", "units", "Sample ID"];
const text = [HEADERS.join(","), "SYN-1,0,1,Au,500,ppb,T1", "SYN-1,1,2,Au,1,ppm,T2", "SYN-1,2,3,Au,2,ppm,T3", "SYN-1,3,4,Au,4000,µg/kg,T4"].join("\n");

test("#5372 a converted row of a column-backed table keeps every field", () => {
  const t = parseTableColumns(text);
  assert.equal(t.columnar, true);
  assert.deepEqual(Object.keys(t.rows[0]), []); // the rows the large-file reader gives: fields are on the prototype
  const out = longRowsInOneUnit(t.rows, t.headers, (a) => a, () => "ppm");
  assert.equal(out.rows.length, 4);
  for (const [i, r] of out.rows.entries()) for (const h of HEADERS.filter((h) => h !== "value")) assert.equal(r[h], t.rows[i][h], `row ${i}: ${h}`);
  assert.equal(out.rows[0].value, 0.5);
  assert.equal(out.rows[1].value, 1);
});

test("#5372 the hand-mapped route counts and says a row it leaves out", () => {
  const geochem = fs.readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.match(geochem, /longPicks\.unknownAnalyte = picked\.reduce\(/);
  assert.match(pickNotes({ unknownAnalyte: 2 }).filter(Boolean).join(), /^2 row\(s\) with an analyte that is not an element/);
});

test("#5372 the sidebar draws the rest of a long import summary, not only an error's", () => {
  const geochem = fs.readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.match(geochem, /: <div key=\{i\} style=\{\{ marginBottom: 4, \.\.\.last \}\}>\{noticeText\(n\)\}\{n\?\.more && <MoreFold/);
});
