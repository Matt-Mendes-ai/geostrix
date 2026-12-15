// TASKS.csv #5043 (Codex audit 35, GS-389) — a trace is measured by the part of it inside the corridor, not by which segments' midpoints are:
// the same straight hole was chosen with two stations and left out with more
import test from "node:test";
import assert from "node:assert/strict";
import { holesInCorridor, lineFromSection } from "../src/lib/fence.js";

const line = lineFromSection({ ax: 0, ay: 0, bx: 0, by: 100 }); // north, 100 m long
const trace = (xs, y = 50) => ({ hole_id: "H", wx: xs, wy: xs.map(() => y), wz: xs.map((x) => -x) });

test("10 % inside is left out however the trace is cut into stations", () => {
  for (const xs of [[-100, 100], [-100, -10, 10, 100], [-100, -60, -20, 20, 60, 100]]) assert.deepEqual(holesInCorridor([trace(xs)], line, 10), [], String(xs));
});

test("just over and just under half, sparse and subdivided", () => {
  for (const [xs, want] of [[[-9, 30], []], [[-9, 9, 10, 30], []], [[-10, 28], ["H"]], [[-10, 0, 10, 28], ["H"]]]) assert.deepEqual(holesInCorridor([trace(xs)], line, 10), want, String(xs));
});

test("the ends of the line: only the part to one corridor past them counts", () => {
  const along = (y0, y1) => ({ hole_id: "H", wx: [0, 0], wy: [y0, y1], wz: [0, 0] });
  assert.deepEqual(holesInCorridor([along(100, 122)], line, 10), []); // 10 of 22 m
  assert.deepEqual(holesInCorridor([along(100, 118)], line, 10), ["H"]); // 10 of 18 m
  assert.deepEqual(holesInCorridor([along(-20, 2)], line, 10), ["H"]);
});
