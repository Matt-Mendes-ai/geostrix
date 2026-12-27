// TASKS.csv #4302 (Kendal review, #4292 item 2 / #4283; design note docs/ideas/layout-sheet-fitting.md 1.1) — one text size for a table, decided over every row of every piece: a continued
// Best intercepts table printed 6.52 pt on its first two pages and 7.00 on the third, because each piece fitted itself and the 'carries on' line widened only the pieces that had one.
// Synthetic rows and a fixed measure (0.55 em a character, 0.6 bold).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { tableFitPt, tableTextFit, collarWholeFit, isTailRow, TABLE_FLOOR_PT } from "../src/lib/collarTable.js";
import { printPx } from "../src/lib/theme.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const measure = (text, px, bold) => String(text).length * px * (bold ? 0.6 : 0.55);
const columns = ["Hole", "From (m)", "To (m)", "Grade (%)", "Including"];
const row = (id, inc = "") => [id, "10.00", "20.00", "0.5123", inc];
const tail = ["Continued on the next page", "", "", "", ""];
// three pieces: the widest 'Including' cell is on the second page only
const p1 = [row("H-1"), row("H-2"), tail], p2 = [row("H-3", "12.00 m @ 0.1244 % (412.00-424.00) +2"), row("H-4"), tail], p3 = [row("H-5"), row("H-6")];
const W = 380;

test("each piece sized itself: the old rule gives three sizes for one table", () => {
  const own = [p1, p2, p3].map((p) => tableTextFit({ columns, parts: [p], fsPx: printPx(7), widthPx: W, minPx: printPx(5), measure }).fs);
  assert.ok(new Set(own.map((x) => x.toFixed(3))).size > 1, own.join(","));
});

test("decided once over every row: the same size for every piece, and the 'carries on' lines are not a column's width", () => {
  const all = [...p1, ...p2, ...p3];
  const fit = tableFitPt({ columns, rows: all, nominalPt: 7, widthPx: W, measure });
  assert.equal(fit.fits, true);
  assert.ok(fit.pt < 7 && fit.pt >= TABLE_FLOOR_PT, String(fit.pt));
  // no piece needs more width than the whole at that size
  for (const p of [p1, p2, p3]) {
    const own = tableTextFit({ columns, parts: [p.filter((r) => !isTailRow(r))], fsPx: printPx(7), widthPx: W, minPx: printPx(5), measure }).fs;
    assert.ok(own >= printPx(fit.pt) - 0.02, `${own} vs ${printPx(fit.pt)}`);
  }
  // a tail row's long text does not change it
  const longTail = ["… and 112 more intercept(s), not shown on this sheet on this page at all", "", "", "", ""];
  assert.deepEqual(tableFitPt({ columns, rows: [...all, longTail], nominalPt: 7, widthPx: W, measure }), fit);
  assert.equal(isTailRow(tail), true);
  assert.equal(isTailRow(row("H-1")), false);
});

test("it stays at the nominal size when everything fits; below the 6 pt floor the headings wrap, then it says so", () => {
  assert.deepEqual(tableFitPt({ columns, rows: [row("H-1")], nominalPt: 7, widthPx: 600, measure }), { pt: 7, wrap: false, fits: true });
  const wide = ["Hole", "Length (m, downhole)", "Grade × length (ppm × m)", "Metal in the two richest samples (%)"];
  const rows = [["H-1", "10.00", "5.1", "62"]];
  // too wide in one line at 6 pt, fine when the headings wrap
  const unwrapped = tableTextFit({ columns: wide, parts: [rows], fsPx: printPx(7), widthPx: 330, minPx: printPx(6), measure });
  assert.equal(unwrapped.fits, false);
  const wrapped = tableFitPt({ columns: wide, rows, nominalPt: 7, widthPx: 330, measure });
  assert.deepEqual([wrapped.wrap, wrapped.fits], [true, true]);
  assert.ok(wrapped.pt >= TABLE_FLOOR_PT);
  // nothing helps in a frame this narrow: the floor, wrapped, and fits: false
  const no = tableFitPt({ columns: wide, rows, nominalPt: 7, widthPx: 120, measure });
  assert.deepEqual([no.pt, no.wrap, no.fits], [TABLE_FLOOR_PT, true, false]);
});

test("a continued collar table: the size comes from its whole list, so every page has it", () => {
  const sorted = Array.from({ length: 60 }, (_, i) => ({ hole_id: `H${String(i + 1).padStart(3, "0")}${i === 41 ? "-WIDEST-ID-OF-ALL" : ""}`, x: 1e5 + i, y: 2e6 + i, z: 10, azimuth: 90, dip: -60, length: 100 + i }));
  const cols = ["Hole", "Easting", "Northing", "Elev. (m)", "Azimuth", "Dip", "Depth (m)"];
  const a = collarWholeFit({ sorted, columns: cols, frameW: 380, fontPt: 7, measure });
  const b = collarWholeFit({ sorted, columns: cols, frameW: 380, fontPt: 7, measure });
  assert.equal(a, b); // memoised: one object per collars array and settings
  assert.ok(a.pt < 7 && a.pt >= TABLE_FLOOR_PT);
  // the first page alone (no wide id) would have fitted larger: it is held to the whole list's size
  const first = collarWholeFit({ sorted: sorted.slice(0, 20), columns: cols, frameW: 380, fontPt: 7, measure });
  assert.ok(first.pt > a.pt, `${first.pt} > ${a.pt}`);
});

test("wired: the send stores fitPt, the pieces copy it; a collar table stamped on continuing; the text size clears it; the pane says what to drop", () => {
  const b = read("src/components/BestIntercepts.jsx");
  assert.match(b, /const fit = tableFitPt\(\{ columns, rows: allRows, nominalPt: 7, widthPx: tableW - 12 - 2, measure: measureTableText\(layoutFontStack\(\)\) \}\);/);
  assert.match(b, /source: "static", fitPt: fit\.pt, \.\.\.\(fit\.wrap \? \{ wrapHead: true \} : \{\}\), \.\.\.\(fit\.fits \? \{\} : \{ fitFails: true \}\)/);
  assert.match(b, /elements: \[\{ \.\.\.table, id: `table_\$\{stamp\}_\$\{k \+ 1\}`/); // the continuation pieces spread the table: they carry it
  const l = read("src/modules/LayoutModule.jsx");
  assert.match(l, /const fs = newFit \? Math\.min\(textFit\.fs, printPx\(fitPtSet\)\) : textFit\.fs, cell =/);
  assert.match(l, /elements: \[\{ \.\.\.t, wholeFit: true \/\* #4302 \*\/ \}\]/);
  assert.match(l, /fitPt: undefined, wrapHead: undefined, fitFails: undefined/);
  assert.match(l, /\{sel\.fitFails && <Note warn role="note">\{tr\("Too wide: drop a column\."\)/);
  // a table with no fitPt prints as before
  assert.match(l, /const fitPtSet = Number\(el\.fitPt\) > 0 \? el\.fitPt : whole \? whole\.pt : null, newFit = fitPtSet != null/);
});
