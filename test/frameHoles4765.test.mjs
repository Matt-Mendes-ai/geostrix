// TASKS.csv #4765 — a Layout legend bound to a top-down frame left out holes the frame shows: holesInFrame read a dip of 0 as 90
// (a horizontal hole became a dot at its collar) and only tested the collar, middle and end, so a long hole crossing the frame with
// all three outside was dropped. It now keeps a dip of 0, tests every trace segment against the frame, and follows the desurveyed
// trace when one is given.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { holesInFrame } from "../src/lib/layoutGeometry.js";

// a 20 m square frame centred at (0, 0): 200 x 200 page px, 0.1 m per px
const frame = (az = 0) => ({ type: "viewport", src: "x", planView: true, trueScale: true, targetWorld: { x: 0, y: 0 }, worldHeightAtTarget: 20, w: 200, h: 200, cameraAzimuthDeg: az });
const ids = (s) => [...s].sort();

test("a horizontal hole (dip 0) that ends inside counts; a long hole that crosses the frame counts", () => {
  const collars = [
    { hole_id: "DH-23-001", x: -20, y: 0, azimuth: 90, dip: 0, length: 20 }, // horizontal, ends at the centre
    { hole_id: "DH-23-002", x: -25, y: 0, azimuth: 90, dip: -60, length: 200 }, // collar, middle and end all outside; crosses
    { hole_id: "DH-23-003", x: -25, y: 0, azimuth: 90, dip: -60, length: 40 }, // control: ends inside
    { hole_id: "DH-23-004", x: -25, y: 10.5, azimuth: 90, dip: 0, length: 100 }, // near miss: passes 0.5 m above the frame
    { hole_id: "DH-23-005", x: 30, y: 0, azimuth: 270, length: 100 }, // no dip: vertical, outside
    { hole_id: "DH-23-006", x: 30, y: 0, azimuth: 270, dip: "", length: 100 }, // blank dip: vertical, outside
  ];
  assert.deepEqual(ids(holesInFrame(frame(), collars)), ["DH-23-001", "DH-23-002", "DH-23-003"]);
});

test("a rotated frame tests its own outline", () => {
  const collars = [
    { hole_id: "DH-23-011", x: -30, y: 0, azimuth: 90, dip: 0, length: 17 }, // ends at x = -13: inside the 45° diamond, outside the square
    { hole_id: "DH-23-012", x: 0, y: 13, azimuth: 0, dip: -90, length: 50 }, // vertical at (0, 13): same
    { hole_id: "DH-23-013", x: 12, y: 12, azimuth: 0, dip: -90, length: 50 }, // inside the square's bounding box corner only
  ];
  assert.deepEqual(ids(holesInFrame(frame(0), collars)), []);
  assert.deepEqual(ids(holesInFrame(frame(45), collars)), ["DH-23-011", "DH-23-012"]);
});

test("a desurveyed trace is followed when given; holes without one stay straight", () => {
  const collars = [
    { hole_id: "DH-23-021", x: -25, y: 30, azimuth: 0, dip: -90, length: 60 }, // vertical collar outside, but the survey bends it in
    { hole_id: "DH-23-022", x: -25, y: 0, azimuth: 90, dip: 0, length: 100 }, // straight it crosses; surveyed it turns away
    { hole_id: "DH-23-023", x: -15, y: 0, azimuth: 90, dip: 0, length: 10 }, // no trace: straight, ends inside
  ];
  const traces = new Map([
    ["DH-23-021", [[-25, 30], [-5, 5], [-3, 2]]],
    ["DH-23-022", [[-25, 0], [-25, -50]]],
  ]);
  assert.deepEqual(ids(holesInFrame(frame(), collars)), ["DH-23-022", "DH-23-023"]);
  assert.deepEqual(ids(holesInFrame(frame(), collars, traces)), ["DH-23-021", "DH-23-023"]);
});

test("the Layout callers pass the project's desurveyed traces", () => {
  const src = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  const calls = src.match(/holesInFrame\([^)]*\)/g) || [];
  assert.ok(calls.length >= 4, calls.join("\n"));
  for (const c of calls) assert.match(c, /frameTraces\(\)/, c);
});
