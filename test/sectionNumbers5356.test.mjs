// TASKS.csv #5356 — numbers beside the holes on sections: what is chosen, what is printed, what fits, and the count of what does not
import test from "node:test";
import assert from "node:assert/strict";
import { numberChoice, withNumberSide, layoutNumbers } from "../src/lib/sectionNumbers.js";
import { numberLogsFor } from "../src/lib/sectionNumberData.js";

test("the choice: at most 2 logs a side, none by default, a log on one side only", () => {
  assert.deepEqual(numberChoice(undefined), { left: [], right: [] });
  assert.deepEqual(numberChoice({ numbers: { left: ["a", "b", "c"], right: "x" } }), { left: ["a", "b"], right: [] });
  let n = withNumberSide({ left: [], right: [] }, "a", "left");
  n = withNumberSide(n, "b", "left");
  assert.deepEqual(withNumberSide(n, "c", "left"), n, "the side is full");
  assert.deepEqual(withNumberSide(n, "a", "right"), { left: ["b"], right: ["a"] });
  assert.deepEqual(withNumberSide(n, "a", "off"), { left: ["b"], right: [] });
});

const holeIds = new Set(["H1"]);
const data = {
  layers: { geotech: [{ hole_id: "H1", from: 0, to: 10, value: 12 }, { hole_id: "H1", from: 10, to: 20, value: "" }, { hole_id: "H1", from: 20, to: 30, value: null }, { hole_id: "H1", from: 30, to: 40, value: 0 }, { hole_id: "H9", from: 0, to: 1, value: 5 }], recovery: [], sg: [], magsusc: [] },
  customLayers: [{ id: "u", name: "UCS_MPa", rows: [{ hole_id: "H1", depth: 5, value: "88" }, { hole_id: "H1", depth: 9, value: "<0.5" }, { hole_id: "H1", depth: 12, value: "soft" }] }],
  assays: [{ hole_id: "H1", from: 2, to: 4, values: { Cu: 1.23456789 }, qualifiers: {} }, { hole_id: "H1", from: 4, to: 6, values: { Cu: 0.01 }, qualifiers: { Cu: "<" } }],
  assayElements: [{ symbol: "Cu", unit: "%" }],
};

test("the data: every numeric log offered; a missing value stays blank (never 0); below detection keeps '<'; printed by gradeText's rule", () => {
  const { choices, logs } = numberLogsFor({ ...data, holeIds, keys: ["geotech", "custom:u:value", "assay:Cu"], isRowVisible: () => true, assayShown: () => true });
  assert.deepEqual(choices.map((c) => c.key), ["geotech", "custom:u:value", "assay:Cu"]);
  const by = Object.fromEntries(logs.map((l) => [l.key, l]));
  assert.equal(by.geotech.head, "RQD %");
  assert.deepEqual(by.geotech.rows.map((r) => [r.md, r.text]), [[5, "12"], [35, "0"]]);
  assert.deepEqual(by["custom:u:value"].rows.map((r) => r.text), ["88", "<0.5"]);
  assert.deepEqual(by["assay:Cu"].rows.map((r) => r.text), ["1.235", "<0.02"]);
  assert.equal(by["assay:Cu"].head, "Cu %");
  assert.deepEqual(numberLogsFor({ ...data, holeIds, keys: [], isRowVisible: () => true, assayShown: () => true }).logs, [], "nothing chosen, nothing sent");
});

const size = 10, widthOf = (s) => String(s).length * 6;
const vertical = (id, x, rows, extra = {}) => ({ id, pts: [{ md: 0, x, y: 100 }, { md: 100, x, y: 500 }], reach: { "-1": 5, "1": 5 }, headBottom: 80, rows, ...extra });
const cols = { left: [{ key: "a", head: "A %" }], right: [{ key: "b", head: "B %" }] };
const dense = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => ({ md: (i + 0.5) * (100 / n), value: f(i), text: String(f(i)) }));
const sum = (o) => Object.values(o).reduce((s, v) => s + v, 0);
const balanced = (r, holes) => {
  for (const k of ["a", "b"]) {
    const inData = holes.reduce((s, h) => s + (h.rows[k]?.length || 0), 0);
    assert.equal(r.items.filter((i) => i.key === k).length + (r.leftOut[k] || 0), inData, `shown + left out = in the data (${k})`);
  }
};

test("thinning down a column: highest and lowest are kept, nothing overlaps, and shown + left out = the data per log", () => {
  const holes = [vertical("H1", 200, { a: dense(100, (i) => (i === 57 ? 1 : i === 33 ? 99 : 50)), b: dense(3) })];
  const r = layoutNumbers({ holes, ...cols, size, widthOf });
  balanced(r, holes);
  assert.ok(sum(r.leftOut) > 50);
  const a = r.items.filter((i) => i.key === "a");
  assert.ok(a.some((i) => i.text === "1") && a.some((i) => i.text === "99"), "extremes");
  const ys = a.map((i) => i.y).sort((p, q) => p - q);
  for (let i = 1; i < ys.length; i++) assert.ok(ys[i] - ys[i - 1] >= size * 1.15 - 1e-6, "no overlap");
  assert.ok(a.every((i) => i.anchor === "end" && i.x < 195) && r.items.filter((i) => i.key === "b").every((i) => i.anchor === "start" && i.x > 205));
  assert.deepEqual(r.headings.map((h) => h.key).sort(), ["a", "b"]);
});

test("close holes: the column that cannot fit goes with its heading, and every one of its numbers is counted", () => {
  const holes = [vertical("H1", 200, { a: dense(4), b: dense(4) }), vertical("H2", 235, { a: dense(4), b: dense(4) })];
  const r = layoutNumbers({ holes, ...cols, size, widthOf });
  balanced(r, holes);
  assert.ok(sum(r.leftOut) >= 4);
  for (const h of ["H1", "H2"]) for (const k of ["a", "b"]) assert.equal(r.headings.some((x) => x.hole === h && x.key === k), r.items.some((x) => x.hole === h && x.key === k), "no heading without numbers");
});

test("an inclined hole: the numbers follow the trace, the heading sits above the collar; a kept set is drawn as it is", () => {
  const hole = { id: "I", pts: [{ md: 0, x: 200, y: 100 }, { md: 100, x: 400, y: 446 }], reach: { "-1": 5, "1": 5 }, headBottom: 80, rows: { a: dense(5), b: dense(5) } };
  const r = layoutNumbers({ holes: [hole], ...cols, size, widthOf });
  balanced(r, [hole]);
  const a = r.items.filter((i) => i.key === "a").sort((p, q) => p.y - q.y);
  assert.ok(a[a.length - 1].x - a[0].x > 100, "follows the trace");
  assert.ok(r.headings.every((h) => Math.abs(h.x - 200) < 60 && h.y <= 80));
  const keep = new Set(r.items.slice(0, 3).map((i) => i.id));
  const again = layoutNumbers({ holes: [hole], ...cols, size: size * 1.4, widthOf, keep });
  assert.deepEqual(new Set(again.items.map((i) => i.id)), keep);
  balanced(again, [hole]);
});

test("numbers outside the frame are not in the section: neither shown nor counted", () => {
  const holes = [vertical("H1", 200, { a: dense(10) })];
  const r = layoutNumbers({ holes, ...cols, size, widthOf, inside: (_x, y) => y <= 300 });
  assert.equal(r.items.length + sum(r.leftOut), 5);
});

test("holes drawn on top of each other get no numbers (nobody could tell whose), and they are counted", () => {
  const holes = [vertical("H1", 200, { a: dense(4), b: dense(4) }), vertical("H2", 201, { a: dense(4), b: dense(4) }), vertical("H3", 500, { a: dense(4) })];
  const r = layoutNumbers({ holes, ...cols, size, widthOf });
  balanced(r, holes);
  assert.deepEqual([...new Set(r.items.map((i) => i.hole))], ["H3"]);
});

test("a fan from one collar keeps its numbers where the holes have parted; a number never stands across another hole", () => {
  const fan = (id, endX) => ({ id, pts: [{ md: 0, x: 300, y: 100 }, { md: 100, x: endX, y: 500 }], reach: { "-1": 5, "1": 5 }, headBottom: 80, rows: { a: dense(10), b: dense(10) } });
  const holes = [fan("F1", 60), fan("F2", 540)];
  const r = layoutNumbers({ holes, ...cols, size, widthOf });
  balanced(r, holes);
  for (const h of ["F1", "F2"]) for (const k of ["a", "b"]) assert.ok(r.items.filter((i) => i.hole === h && i.key === k).length >= 6, `${h} ${k}`);
  const xAt = (pts, y) => pts[0].x + ((pts[1].x - pts[0].x) * (y - pts[0].y)) / (pts[1].y - pts[0].y);
  for (const i of r.items) {
    const other = holes.find((h) => h.id !== i.hole), x = xAt(other.pts, i.y), x0 = i.anchor === "end" ? i.x - widthOf(i.text) : i.x, x1 = x0 + widthOf(i.text);
    assert.ok(x < x0 || x > x1, "clear of the other hole");
  }
});

test("the screen's choice is kept for the exports while the figure is not zoomed in (the zoom is an object, never falsy)", async () => {
  const w = (await import("node:fs")).readFileSync(new URL("../src/components/SectionWindow.jsx", import.meta.url), "utf8");
  assert.match(w, /if \(!printing && !\(zoom\?\.k > 1\) && numberKeep\) numberKeep\.current = /);
});
