// TASKS.csv #5724 (#2530, #2919) — the hand check beside a closed body: metres logged times the area each hole stands for. It took the hull of the logged
// holes over their number, without the half spacing round the outer ones: four holes on a 50 m grid gave 625 m2 each. Every figure here is worked by hand.
import test from "node:test";
import assert from "node:assert/strict";
import { areaPerHole, handVolume } from "../src/lib/handVolume.js";

const near = (a, b, m) => assert.ok(a != null && Math.abs(a - b) < 1e-6 * b, `${m}: ${a}, by hand ${b}`);
const grid = (nx, ny, dx, dy, x0 = 412000, y0 = 6210000) => Array.from({ length: nx * ny }, (_, i) => ({ x: x0 + Math.floor(i / ny) * dx, y: y0 + (i % ny) * dy }));

test("a grid: each hole stands for one cell, the outer holes too", () => {
  near(areaPerHole(grid(2, 2, 50, 50)), 2500, "four holes on 50 x 50"); // the hull is 2,500 m2 in all, 625 a hole
  near(areaPerHole(grid(5, 5, 60, 50)), 3000, "60 x 50");
  const g = grid(5, 5, 50, 50);
  near(areaPerHole(g.slice(10, 15), [...g.slice(0, 10), ...g.slice(15)]), 2500, "one row logged inside a grid: the holes beside it give the width");
  near(areaPerHole([g[6], g[7]], g.filter((_, i) => i !== 6 && i !== 7)), 2500, "two holes logged inside a grid");
  near(areaPerHole(Array.from({ length: 36 }, (_, i) => ({ x: Math.floor(i / 6) * 60 + (i % 2) * 30, y: (i % 6) * 40 }))), 2400, "offset rows, 60 along and 40 between");
  const turned = g.map((p) => ({ x: 0.8 * (p.x - 412000) - 0.6 * (p.y - 6210000), y: 0.6 * (p.x - 412000) + 0.8 * (p.y - 6210000) }));
  near(areaPerHole(turned), 2500, "a grid turned 37 degrees");
  const all = grid(15, 15, 25, 50); near(areaPerHole(all.slice(75), all.slice(0, 75)), 1250, "25 x 50 logged in two thirds of it (#2919 gave 1,050)");
});

test("lines and fences: the hole spacing times the line spacing, not the nearest hole squared", () => {
  near(areaPerHole(grid(4, 7, 100, 50)), 5000, "lines 100 x 50"); near(areaPerHole(grid(4, 9, 160, 40)), 6400, "lines 160 x 40"); near(areaPerHole(grid(3, 9, 200, 25)), 5000, "fences 200 x 25");
});

test("no figure where none is honest", () => {
  const g = grid(5, 5, 50, 50);
  assert.equal(areaPerHole(grid(8, 1, 50, 0)), null, "a single row: nothing says how far it reaches to the sides");
  assert.equal(areaPerHole(grid(8, 1, 50, 0).map((p, i) => ({ x: p.x, y: p.y + [6, -4, 9, 0, -7, 3, 8, -5][i] }))), null, "a row that wanders a few metres");
  assert.equal(areaPerHole(g.slice(0, 1), g.slice(1)), null, "one hole logs it");
  assert.equal(areaPerHole(grid(2, 2, 50, 50).slice(1)), null, "three holes make one triangle: no pattern to read");
  assert.equal(areaPerHole([]), null); assert.equal(areaPerHole(null), null);
  const cluster = [...grid(4, 4, 100, 100), ...grid(4, 4, 10, 10, 412135, 6210135)];
  assert.equal(areaPerHole(cluster), null, "a cluster 10 m apart in 100 m drilling: no one area fits");
  assert.equal(areaPerHole(g.flatMap((p) => [p, { ...p }])), null, "holes side by side where they cut the unit");
});

const straight = (hole_id, x, y, dip = 90, len = 200) => { const h = Math.cos((dip * Math.PI) / 180), v = Math.sin((dip * Math.PI) / 180); return { hole_id, pts: [0, 50, 100, 150, len].map((md) => ({ md, x: x + md * h, y, z: 1000 - md * v })) }; };

test("the volume: a slab 20 m thick under four holes on 50 m is 4 x 2,500 x 20 = 200,000 m3; the dip of the holes does not change it", () => {
  const P = grid(2, 2, 50, 50);
  const a = handVolume(P.map((_, i) => ({ hole_id: `DH-${i}`, from: 40, to: 60 })), P.map((p, i) => straight(`DH-${i}`, p.x, p.y)));
  near(a.m3, 200000, "vertical holes"); near(a.metres, 80, "metres"); near(a.areaM2, 2500, "area"); assert.equal(a.holes, 4);
  const s = Math.sin(Math.PI / 3), b = handVolume(P.map((_, i) => ({ hole_id: `DH-${i}`, from: 40 / s, to: 60 / s })), P.map((p, i) => straight(`DH-${i}`, p.x, p.y, 60)));
  near(b.m3, 200000, "holes at 60 degrees, 23.1 m of it logged in each");
});

test("holes fanned from one pad are taken where they cut the unit, not at the collar; a hole that stops above it is not counted", () => {
  // four holes from one collar, each to its own point of a 50 m square 100 m down
  const T = [[25, 25], [-25, 25], [-25, -25], [25, -25]].map(([x, y], i) => ({ hole_id: `DH-${i}`, pts: [{ md: 0, x: 0, y: 0, z: 0 }, { md: 100, x, y, z: -100 }] }));
  const a = handVolume(T.map((t) => ({ hole_id: t.hole_id, from: 98, to: 100 })), T);
  assert.ok(Math.abs(a.areaM2 - 2450) < 1, `at 99 m each is 0.99 of the way: 49.5 x 49.5 = 2,450 m2, got ${a.areaM2}`);
  const g = grid(3, 3, 50, 50), holes = g.map((p, i) => straight(`DH-${i}`, p.x, p.y)), runs = [0, 1, 3, 4].map((i) => ({ hole_id: `DH-${i}`, from: 100, to: 110 }));
  near(handVolume(runs, [...holes, straight("SHORT", 412025, 6210025, 90, 60)]).areaM2, 2500, "a 60 m hole in the middle says nothing at 105 m");
  assert.equal(handVolume(runs, []), null); assert.equal(handVolume([], holes), null);
});
