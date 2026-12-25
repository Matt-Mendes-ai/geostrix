// TASKS.csv #5668 — the Report look of a section: compass ends, marks along the top, pads, where the title block goes. Made-up numbers.
import test from "node:test";
import assert from "node:assert/strict";
import { tieStarterFurniture } from "../src/lib/layoutLinks.js";
import { readFileSync } from "node:fs";
import { compassName, niceStep, ticksIn, topMarks, padGroups, titleCorner, densify, reportIntercepts, placeBoxes, fillAreas, closedRings, extendToEdges, nameSpot, clearLabels, gridBoxes } from "../src/lib/sectionReport.js";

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

// TASKS.csv #5669 — made-up gold assays in two made-up holes
const sample = (hole_id, from, to, value) => ({ hole_id, assay: { sym: "Au", from, to, value, u: "ppm" } });
const PTS = [sample("A", 0, 2, 0.1), sample("A", 2, 4, 1), sample("A", 4, 6, 9), sample("A", 6, 8, 1), sample("A", 8, 10, 0.1), sample("B", 0, 2, 2), sample("B", 2, 4, 0.1)];

test("intercepts by Best intercepts' rule, the including runs inside them, best first", () => {
  const got = reportIntercepts(PTS, { sym: "Au", cutoff: 0.5, includeCutoff: "5", dilution: 2, minLength: 0 });
  assert.deepEqual([got.cutoff, got.includeCutoff, got.dilution], [0.5, 5, 2]);
  assert.deepEqual(got.rows.map((r) => [r.hole_id, r.from, r.to, r.including.map((i) => [i.from, i.to])]), [["A", 2, 8, [[4, 6]]], ["B", 0, 2, []]]);
  assert.equal(reportIntercepts(PTS, { sym: "Au", cutoff: 0.5, includeCutoff: "", dilution: 2 }).includeCutoff, null);
  assert.equal(reportIntercepts([], null), null);
});

test("boxes keep off each other and off the intercepts, leaders off other intercepts; one with no room is left out", () => {
  const frame = { x: 0, y: 0, w: 600, h: 400 };
  const item = (key, x, y) => ({ key, x, y, w: 100, h: 40, bar: densify([[x, y - 15], [x, y + 15]], 5) });
  const items = [item("a", 300, 100), item("b", 340, 110), item("c", 360, 130)];
  const got = placeBoxes(items, { frame });
  assert.equal(got.size, 3);
  const rects = [...got.values()].map((p) => ({ ...p, w: 100, h: 40 }));
  for (const [i, a] of rects.entries()) for (const b of rects.slice(i + 1)) assert.ok(a.x + 100 <= b.x || b.x + 100 <= a.x || a.y + 40 <= b.y || b.y + 40 <= a.y);
  for (const r of rects) for (const it of items) assert.ok(!it.bar.some(([x, y]) => x >= r.x && x <= r.x + 100 && y >= r.y && y <= r.y + 40));
  assert.equal(placeBoxes(items, { frame: { x: 250, y: 60, w: 90, h: 60 } }).size, 0);
});

// four holes closing in on each other, eight intercepts best first: the weak ones near the top took the room, and the best of two holes had no box
test("where the boxes do not all fit, only the weakest go without: never a better one than one boxed", () => {
  const holes = { a: [[557, 277], [703, 543]], b: [[837, 275], [673, 559]], c: [[873, 275], [680, 643]], d: [[904, 275], [680, 684]] };
  const at = [[684, 507, "a"], [688, 532, "b"], [707, 499, "b"], [712, 627, "d"], [651, 443, "a"], [695, 615, "c"], [656, 455, "a"], [717, 482, "b"]];
  for (const k of [1, 1.1, 1.23, 1.35]) {
    const line = Object.fromEntries(Object.entries(holes).map(([h, p]) => [h, p.map((q) => q.map((v) => v / k))]));
    const items = at.map(([X, Y, h], i) => {
      const [[x0, y0], [x1, y1]] = line[h], L = Math.hypot(x1 - x0, y1 - y0), u = [((x1 - x0) / L) * 4, ((y1 - y0) / L) * 4], x = X / k, y = Y / k;
      return { key: `r${i}`, x, y, w: 300 / k, h: 100 / k, bar: densify([[x - u[0], y - u[1]], [x + u[0], y + u[1]]], 6) };
    });
    const opts = { frame: { x: 429 / k, y: 205 / k, w: 826 / k, h: 552 / k }, avoid: [{ x: 881 / k, y: 568 / k, w: 355 / k, h: 181 / k }], taken: Object.values(line).flatMap((p) => densify(p)) };
    const got = placeBoxes(items, opts);
    assert.ok(got.size >= 3 && got.size < 8, `${got.size} boxes at ${k}`);
    assert.deepEqual([...got.keys()].sort(), items.slice(0, got.size).map((i) => i.key), `the best ${got.size} at ${k}`);
    const again = placeBoxes(items, opts);
    assert.deepEqual([...again], [...got]);
    assert.notEqual(again, got); // a caller's change does not reach the layout kept
  }
});

// TASKS.csv #5702 — grades rounded to three figures got zeros to line up with the others: 10.051 stood as 10.10
test("a box's grade is the average rounded once, whatever its size", () => {
  const values = [10.051, 101.236, 2.128, 0.9];
  const points = values.flatMap((v, h) => [[0, 5, 0.01], [5, 10, v], [10, 20, 0.01]].map(([from, to, value]) => ({ hole_id: `H${h}`, assay: { sym: "Au", from, to, value, u: "g/t" } })));
  const got = reportIntercepts(points, { sym: "Au", cutoff: 0.5, includeCutoff: "", dilution: 2, minLength: 0 });
  const said = new Map(got.rows.map((r) => [r.hole_id, r.text.match(/@ (\S+)/)[1]]));
  assert.deepEqual(["H0", "H1", "H2"].map((h) => said.get(h)), ["10.05", "101.24", "2.13"]);
});

// TASKS.csv #5714 — one number of decimals a figure: three significant figures of the largest average, never fewer than two of the smallest
test("decimals follow the largest and the smallest average shown, and 'incl.' runs count", () => {
  const said = (values, more = {}) => {
    const points = values.flatMap((v, h) => [[0, 5, v / 1000], [5, 10, v], [10, 20, v / 1000]].map(([from, to, value]) => ({ hole_id: `H${h}`, assay: { sym: "Au", from, to, value, u: "g/t" } })));
    const got = reportIntercepts(points, { sym: "Au", cutoff: Math.min(...values) / 2, includeCutoff: "", dilution: 2, minLength: 0, ...more });
    return got.rows.flatMap((r) => [r, ...r.including].map((i) => i.text.match(/@ (\S+)/)[1])).sort((a, b) => Number(a) - Number(b));
  };
  assert.deepEqual(said([1.32, 0.34]), ["0.34", "1.32"]);
  assert.deepEqual(said([20.4, 0.052]), ["0.052", "20.400"]);
  assert.deepEqual(said([7.2, 1.2]), ["1.20", "7.20"]);
  assert.deepEqual(said([61.27, 48.3]), ["48.3", "61.3"]);
  // a run inside a hole's result (30 g/t in 2 and 30 g/t) takes a decimal off nothing: it is the largest shown
  const points = [[0, 5, 2], [5, 10, 30], [10, 20, 0.01]].map(([from, to, value]) => ({ hole_id: "H", assay: { sym: "Au", from, to, value, u: "g/t" } }));
  const got = reportIntercepts(points, { sym: "Au", cutoff: 1, includeCutoff: 20, dilution: 2, minLength: 0 });
  assert.deepEqual([got.rows[0].text, got.rows[0].including[0]?.text].map((t) => t.match(/@ (\S+)/)[1]), ["16.0", "30.0"]);
});

// TASKS.csv #5670 — made-up contacts
test("only what was drawn is filled: down to the next contact, across the drawn length; crossing lines fill nothing", () => {
  const got = fillAreas([{ id: "u", unit: "Shale", pts: [[0, 90], [100, 90]] }, { id: "l", unit: "Dolostone", pts: [[20, 50], [60, 50]] }], { minL: 0, maxL: 120, minZ: 0 });
  const lowest = (a, x) => Math.min(...a.rings.flat().filter((q) => q[0] === x).map((q) => q[1]));
  assert.deepEqual(got.areas.map((a) => a.unit), ["Shale", "Dolostone"]);
  assert.equal(lowest(got.areas[0], 0), 0); // nothing under it there: to the frame's bottom
  assert.equal(lowest(got.areas[0], 100), 0);
  assert.ok(got.areas[0].rings.flat().some((q) => q[0] === 40 || q[1] === 50));
  assert.equal(Math.max(...got.areas[1].rings.flat().map((q) => q[0])), 60); // no further than drawn
  const cross = fillAreas([{ id: "a", unit: "A", pts: [[0, 0], [10, 10]] }, { id: "b", unit: "B", pts: [[0, 10], [10, 0]] }], { minL: 0, maxL: 10, minZ: -5 });
  assert.deepEqual([cross.areas.length, cross.crossing], [0, [["A", "B"]]]);
});

test("to the edge, overburden up to the ground, a solid's closed cut", () => {
  assert.deepEqual(extendToEdges([[10, 10], [20, 20]], 0, 30), [[0, 0], [10, 10], [20, 20], [30, 30]]);
  const ob = fillAreas([{ id: "o", unit: "Overburden", pts: [[0, 80], [10, 80]] }], { minL: 0, maxL: 10, minZ: 0, ground: () => 100 });
  assert.deepEqual([Math.min(...ob.areas[0].rings[0].map((q) => q[1])), Math.max(...ob.areas[0].rings[0].map((q) => q[1]))], [80, 100]);
  assert.equal(closedRings([[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 0], [5, 5, 6, 6]]).length, 1);
});

test("a unit's name sits inside its shape, off the holes, turned where it only fits upright", () => {
  const wide = [[[0, 0], [200, 0], [200, 100], [0, 100]]];
  const got = nameSpot(wide, 80, 14, [[100, 50]]);
  assert.equal(got.turn, 0);
  assert.ok(Math.abs(got.x - 100) > 40 || Math.abs(got.y - 50) > 7);
  assert.equal(nameSpot([[[0, 0], [30, 0], [30, 200], [0, 200]]], 80, 14).turn, -90);
  assert.equal(nameSpot([[[0, 0], [10, 0], [10, 10]]], 80, 14), null);
});

test("crowded labels: each kept only clear of those before it", () => {
  assert.deepEqual(clearLabels([{ k: 1, x: 0, y: 0, w: 10, h: 5 }, { k: 2, x: 5, y: 1, w: 10, h: 5 }, { k: 3, x: 20, y: 0, w: 10, h: 5 }]).map((r) => r.k), [1, 3]);
});

test("Report grades share their decimals; a Report picture adds no second scale bar", () => {
  const els = [{ id: "scale", type: "scale", meters: 100 }];
  const view = { id: "i", type: "image", naturalW: 900, naturalH: 900, w: 500, h: 500, worldWidthAtCaptureM: 200 };
  assert.equal(tieStarterFurniture(els, view).length, 1);
  assert.equal(tieStarterFurniture(els, { ...view, barDrawn: true }).length, 0);
});

test("crowded section: a grid in the order of the holes, no leader through a box", () => {
  const items = [500, 100, 300, 120, 520, 320, 700].map((x, i) => ({ key: i, x, y: 400, w: 200, h: 70 }));
  const m = gridBoxes(items, { x: 0, width: 800, top: 0, rowH: 80, rows: 2 });
  assert.equal(m.size, 6, "the first six, the best");
  const boxes = [...m].map(([key, p]) => ({ key, x: p.x, y: p.y, w: 200, h: 70 }));
  for (const [key, p] of m) {
    const path = [p.lead, ...(p.via || []), [items[key].x, items[key].y]];
    for (let i = 1; i < path.length; i++) for (let t = 0.01; t < 1; t += 0.01) {
      const px = path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t, py = path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t;
      assert.ok(!boxes.some((b) => b.key !== key && px > b.x && px < b.x + b.w && py > b.y && py < b.y + b.h), `leader ${key}`);
    }
  }
});
