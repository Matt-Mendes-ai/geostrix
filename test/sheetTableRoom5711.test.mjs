// TASKS.csv #5711 — a long Best intercepts table ran through the data credit at the foot of the sheet: the sheet kept every row the table had. It now
// keeps the rows that fit above the credit and counts the rest. Made-up rows.
import test from "node:test";
import assert from "node:assert/strict";
import { interceptsSheet, tableRoomRows } from "../src/lib/layoutSheets.js";
import { starterLayout } from "../src/lib/layoutCredits.js";

const columns = ["Hole", "From (m)", "To (m)", "Au (g/t)"];
const rows = (n) => Array.from({ length: n }, (_, i) => [`DH-${i + 1}`, "1.00", "2.00", "3.00"]);
const tail = (text) => [text, "", "", ""];
const note = "Grades are weighted by length. Grades are uncut: no top cut has been applied. Lengths are downhole, not true widths. Screening tool: verify any intercept against the raw assay certificates before reporting it.";
const table = (n, over = {}) => ({ id: "t", type: "table", source: "static", title: "Best intercepts", note, fitPt: 7, fontPt: 8, x: 40, y: 40, w: 630, columns, rows: [...rows(n), tail("… and 1000 more intercept(s), not shown on this sheet")], ...over });
const credit = "Drilling data courtesy of Example Metals. Used with permission; see the data disclaimer.";

test("#5711 a long table stops above the credit and says how many rows the sheet leaves out", () => {
  for (const format of [{ size: "a4", orientation: "landscape" }, { size: "a4", orientation: "portrait" }, { size: "letter", orientation: "landscape" }]) {
    const [title, t] = interceptsSheet({ format, credit, source: table(80), more: 1000, stamp: 1 }).elements;
    assert.ok(title);
    const data = t.rows.slice(0, -1), room = starterLayout(format, credit).credits.y - t.y;
    assert.equal(t.rows.at(-1)[0], `… and ${1000 + 80 - data.length} more intercept(s), not shown on this sheet`);
    assert.ok(data.length >= 15 && data.length < 80, `${format.size} ${format.orientation}: ${data.length} rows`);
    assert.deepEqual(data, rows(data.length)); // the best rows, in order
    // 7 pt rows print about 16 px high; the title, headings and a note of three lines take about 80
    assert.ok(80 + 16 * t.rows.length <= room, `${format.size} ${format.orientation}: ${t.rows.length} rows in ${room} px`);
    assert.ok(80 + 16 * (t.rows.length + 4) > room, `${format.size} ${format.orientation}: ${t.rows.length} rows leave ${room} px half empty`);
  }
});

test("#5711 a table that fits keeps every row, and a split one gets its count line", () => {
  const short = table(10);
  assert.deepEqual(interceptsSheet({ format: null, credit, source: short }).elements[1].rows, short.rows);
  const bare = table(90, { rows: rows(90) });
  const out = interceptsSheet({ format: null, credit, source: bare }).elements[1].rows;
  assert.equal(out.at(-1)[0], `… and ${90 - (out.length - 1)} more intercept(s), not shown on this sheet`);
  assert.ok(tableRoomRows(short, 400) > 10);
});
