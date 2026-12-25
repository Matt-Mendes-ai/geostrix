// TASKS.csv #5705 — a plan map's inset windows: their numbers stand clear of the holes and insets, and names keep off their dashed sides. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { planInsets, windowMark, windowSides } from "../src/lib/planInset.js";

const meets = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const win = { x: 300, y: 200, w: 120, h: 90 };

test("a window's number stands above its left corner where that is free, and elsewhere round it where it is not", () => {
  const free = windowMark(win, { fontPx: 9, w: 800, h: 600 });
  assert.ok(free.x1 <= win.x + 20 && free.y1 <= win.y, JSON.stringify(free));
  // holes on the corner, another inset over the right of the window, a trace down the left
  const avoid = [{ x0: 292, y0: 180, x1: 330, y1: 200 }, { x0: 380, y0: 100, x1: 700, y1: 560 }], lines = [[[294, 180], [294, 320]]];
  const got = windowMark(win, { fontPx: 9, w: 800, h: 600, avoid, lines });
  for (const a of avoid) assert.ok(!meets(got, a), JSON.stringify(got));
  assert.ok(!(got.x0 < 295 && got.x1 > 293 && got.y0 < 320 && got.y1 > 180), "not on the trace");
  assert.ok(got.x0 >= win.x - 24 && got.x1 <= win.x + win.w + 24 && got.y0 >= win.y - 24 && got.y1 <= win.y + win.h + 24, "still at its window");
  assert.ok(windowMark({ x: 2, y: 2, w: 100, h: 80 }, { fontPx: 9, w: 800, h: 600 }).x0 >= 0, "never off the map");
});

test("the window's four sides, as wide as the dashed line", () => {
  assert.deepEqual(windowSides(win).map((s) => [s.x0, s.y0, s.x1, s.y1]), [[299.5, 199.5, 420.5, 200.5], [419.5, 199.5, 420.5, 290.5], [299.5, 289.5, 420.5, 290.5], [299.5, 199.5, 300.5, 290.5]]);
});

test("two insets: each number is clear of both insets and of the collars, and names keep off the windows' sides unless that costs names", () => {
  // two far-apart knots of drilling
  const knot = (p, x0, y0) => Array.from({ length: 80 }, (_, i) => { const x = x0 + (i % 10) * 3, y = y0 + Math.floor(i / 10) * 3; return { id: `${p}${i}`, ax: x, ay: y, bx: x + 1, by: y, path: null, inside: true }; });
  const holes = [...knot("A", 150, 120), ...knot("B", 620, 430)];
  const toLabel = holes.map((h) => ({ id: h.id, hole: h.id, x: h.ax, y: h.ay }));
  const run = (cost) => {
    const asked = [];
    const got = planInsets({ holes, w: 800, h: 600, scale: 25000, fontPx: 9, r: 4, toLabel, labels: { placed: [], missed: toLabel.map((p) => p.id), skipped: 160 },
      place: (boxes, points) => { const sides = boxes.filter((b) => Math.min(b.x1 - b.x0, b.y1 - b.y0) <= 1.01).length; asked.push(sides); const missed = points.map((p) => p.id); return { placed: [], missed: sides ? [...missed, ...Array(cost).fill("x")] : missed, skipped: 0 }; } });
    return { got, asked };
  };
  const { got, asked } = run(0);
  assert.equal(got.insets.length, 2);
  assert.ok(asked.includes(8), "both windows' four sides are kept off");
  for (const i of got.insets) {
    for (const o of got.insets) assert.ok(!meets(i.mark, o.box), "clear of the insets");
    for (const h of holes) assert.ok(!meets(i.mark, { x0: h.ax - 4, y0: h.ay - 4, x1: h.ax + 4, y1: h.ay + 4 }), `clear of ${h.id}`);
  }
  assert.equal(got.labels.missed.includes("x"), false);
  assert.equal(run(2).got.labels.missed.filter((v) => v === "x").length, 2, "a couple of names is a fair price");
  assert.equal(run(20).got.labels.missed.includes("x"), false, "twenty is not: the names may cross the sides instead");
});
