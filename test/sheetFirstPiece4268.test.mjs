// TASKS.csv #4268 (Kendal review) — the one-click Intercepts table and Hole log sheets were made from the LAST piece of a continued table or a
// split strip log. They now take the first piece of the table (its best rows and caveat note, saying how many rows it leaves out) and the whole
// log. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sheetSources, interceptsSheet, logSheet, planSheet, titleLines } from "../src/lib/layoutSheets.js";
import { stripLogSliceElements } from "../src/lib/stripLogPages.js";

const cols = ["Hole", "From (m)", "To (m)", "Grade"];
const row = (i) => [`DH-23-00${(i % 3) + 1}`, String(i * 10), String(i * 10 + 5), String(100 - i)];
const tail = (t) => [t, "", "", ""];
function sent() { // what 'Continue on new pages' sends: a first table with the note, then continuations
  const first = { id: "table_7", type: "table", source: "static", title: "Best intercepts: Cu ≥ 480 ppm", note: "Screening tool.", columns: cols, rows: [row(0), row(1), row(2), tail("Continued on the next page")], w: 560 };
  const c2 = { ...first, id: "table_7_1", continues: "table_7", note: "", title: "Best intercepts, continued: Cu", rows: [row(3), row(4), tail("Continued on the next page")] };
  const c3 = { ...first, id: "table_7_2", note: "", title: "Best intercepts, continued: Cu", rows: [row(5)] }; // an older continuation: no `continues`, read from its id
  return [{ elements: [first] }, { elements: [c2] }, { elements: [c3] }];
}

test("#4268 a continued Best intercepts table: the sheet takes the first piece (best rows, the note) and says how many rows it leaves out", () => {
  const s = sheetSources(sent());
  assert.equal(s.intercepts.id, "table_7");
  assert.equal(s.interceptsMore, 3);
  const t = interceptsSheet({ source: s.intercepts, more: s.interceptsMore, stamp: 1 }).elements.find((e) => e.type === "table");
  assert.deepEqual(t.rows.slice(0, 3), [row(0), row(1), row(2)]);
  assert.deepEqual(t.rows[3], tail("… and 3 more intercept(s), not shown on this sheet"));
  assert.equal(t.note, "Screening tool.");
  assert.equal(t.continues, undefined);
  // a newer send wins, continued or not
  const s2 = sheetSources([...sent(), { elements: [{ id: "table_9", type: "table", source: "static", columns: cols, rows: [row(0)] }] }]);
  assert.equal(s2.intercepts.id, "table_9");
  assert.equal(s2.interceptsMore, 0);
  assert.equal(interceptsSheet({ source: s2.intercepts, more: 0 }).elements[1].rows.length, 1);
});

test("#4268 a sheet's own copy is not the next sheet's source while an original is left", () => {
  const pages = sent();
  const sheet = interceptsSheet({ source: sheetSources(pages).intercepts, more: 3, stamp: 5 }).elements.find((e) => e.type === "table");
  assert.equal(sheet.sheetCopy, true);
  const again = sheetSources([...pages, { elements: [sheet] }]);
  assert.equal(again.intercepts.id, "table_7", "the first piece again, not the copy");
  assert.equal(again.interceptsMore, 3);
  assert.equal(sheetSources([{ elements: [sheet] }]).intercepts, sheet, "with the original gone, the copy serves");
});

test("#4268 a split strip log: the Hole log sheet lays out its FIRST page at its depth scale (Main: readable), and says what it leaves out", () => {
  const el = { id: "img_3", type: "image", label: "Strip log — DH-23-001", src: "data:image/png;base64,AAAA", naturalW: 540, naturalH: 2300, w: 540, h: 2300, aspect: 540 / 2300, depthHeightAtCaptureM: 600 };
  const split = { k: 0.5, w: 270, pages: [{ parts: [[0, 780]], h: 390, from: 0, to: 200 }, { parts: [[780, 1540]], h: 380, from: 200, to: 400 }, { parts: [[1540, 2300]], h: 380, from: 400, to: 600 }] }; // as splitStripLog makes it
  const pages = split.pages.map((_, i) => ({ elements: stripLogSliceElements(el, split, i, { x: 40, y: 40, holeLabel: "Strip log DH-23-001", batchId: "b1" }) }));
  const s = sheetSources(pages);
  assert.equal(s.log.slice.page, 1, "the first page, not the last");
  assert.equal(s.logEnd, 600);
  const els = logSheet({ source: s.log, format: { size: "A4", orientation: "portrait" }, stamp: 2, end: s.logEnd }).elements;
  const l = els.find((e) => e.type === "image"), note = els.find((e) => e.type === "text");
  assert.equal(l.slice.page, 1);
  assert.equal(l.w, 270, "at the size it was split at: its depth scale");
  assert.equal(note.text, "0–200 m of 600 m: the rest on the strip log's split pages.");
  assert.ok(note.y >= l.y + l.h);
  assert.equal(els[0].text, "{project}: Strip log — DH-23-001");
  // a log that is not split: the whole picture, no note
  const whole = logSheet({ source: el, format: { size: "A4", orientation: "portrait" }, stamp: 3 }).elements;
  assert.ok(!whole.some((e) => e.type === "text"));
});

test("#4268 a title wide enough for the page, and a title that wraps pushes the frame down", () => {
  const plan = planSheet({ collars: [{ hole_id: "DH-23-001", x: 0, y: 0, z: 0 }, { hole_id: "DH-23-002", x: 300, y: 200, z: 0 }], presets: [1000, 2000, 5000, 10000] });
  const title = plan.elements.find((e) => e.type === "title"), map = plan.elements.find((e) => e.type === "drillplan");
  assert.ok(title.w > 900, String(title.w));
  assert.equal(titleLines("{project}: drill plan", title.w), 1);
  assert.equal(titleLines("x".repeat(120), 700), 3);
  const t = interceptsSheet({ source: { type: "table", source: "static", title: "Best intercepts: Cu ≥ 480 ppm, dilution ≤ 2 m, min 0 m" } }).elements;
  assert.equal(t[0].text, "{project}: best intercepts");
  assert.ok(map.y >= 90 && t[1].y >= 90);
});

test("#4268 wiring: continuation tables name their first table; the page module passes the left-out count", () => {
  assert.match(readFileSync(new URL("../src/components/BestIntercepts.jsx", import.meta.url), "utf8"), /id: `table_\$\{stamp\}_\$\{k \+ 1\}`, continues: table\.id/);
  assert.match(readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8"), /more: sheetSrc\.interceptsMore \/\* #4268 \*\/, moreText: \(n\) => tr\("… and \{n\} more intercept\(s\), not shown on this sheet", \{ n \}\)/);
});
