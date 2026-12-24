// TASKS.csv #5668 — the Report look of a section: compass ends, marks along the top, pads, where the title block goes. Made-up numbers.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compassName, niceStep, ticksIn, topMarks, padGroups, titleCorner, densify } from "../src/lib/sectionReport.js";

test("ends named by direction, round marks", () => {
  assert.deepEqual([compassName(70), compassName(250), compassName(-5)], ["ENE", "WSW", "N"]);
  assert.equal(niceStep(160), 50);
  assert.deepEqual(ticksIn(470, 640, 50), [500, 550, 600]);
});

test("eastings for a line running east-west, northings for a north-south one, placed along the line", () => {
  const ew = topMarks({ ax: 1000, ay: 5000, bx: 1200, by: 5000 }, 0, 200);
  assert.equal(ew.axis, "E");
  assert.deepEqual(ew.marks.map((m) => [m.value, m.l]), [[1000, 0], [1050, 50], [1100, 100], [1150, 150], [1200, 200]]);
  const ns = topMarks({ ax: 1000, ay: 5200, bx: 1000, by: 5000 }, 0, 200); // drawn southwards: northings fall along it
  assert.equal(ns.axis, "N");
  assert.equal(ns.marks.find((m) => m.value === 5150).l, 50);
});

test("collars a few pixels apart are one pad; the title block takes a clear corner or goes below", () => {
  assert.deepEqual(padGroups([{ id: "A", x: 10, y: 10 }, { id: "B", x: 14, y: 12 }, { id: "C", x: 60, y: 10 }]).map((p) => p.ids), [["A", "B"], ["C"]]);
  const frame = { x: 0, y: 0, w: 1000, h: 600 }, box = { w: 300, h: 200 };
  assert.deepEqual(titleCorner([], box, frame), { x: 692, y: 392 });
  assert.deepEqual(titleCorner([[900, 500]], box, frame), { x: 8, y: 392 });
  assert.equal(titleCorner(densify([[0, 500], [1000, 500]]), box, frame), null); // a line passing through both corners
});

test("wiring: the switch is saved in the section's labels, and Layout gets no second key", () => {
  const w = readFileSync(new URL("../src/components/SectionWindow.jsx", import.meta.url), "utf8");
  assert.match(w, /const report = labels\.look === "report";/);
  assert.match(w, /changeLabels\(\{ look: id \}\)/);
  assert.match(w, /legendItems: report \? \[\] : keyRows\(true\)/);
});
