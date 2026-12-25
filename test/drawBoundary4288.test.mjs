// TASKS.csv #4288 (Kendal review) — a boundary could not be drawn on the Maps plan, only imported from a file. 'Draw boundary' beside Measure:
// click the corners, Undo the last, Save boundary adds a closed ring to Boundaries (draped on the terrain when there is one).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#4288 the plan draws a boundary and saves it as a closed ring", () => {
  const p = src("components/MapsPlanView.jsx");
  assert.ok(p.includes('label={tr("Boundary")} name={tr("Draw boundary")}')); // #5706: a square button of the strip
  assert.ok(p.includes("setDrawB((b) => ({ ...b, pts: [...b.pts, p] }))"), "a click (not a drag) adds a corner");
  assert.ok(p.includes("const ring = [...drawB.pts, drawB.pts[0]]"));
  assert.ok(p.includes('addBoundary({ name, polylines: [ring], closedFlags: [true], drapeMode: terrain ? "terrain" : "flat"'));
  assert.ok(p.includes("disabled={drawB.pts.length < 3}"), "three corners at least");
  assert.ok(p.includes("onDoubleClick={measuring || drawB ? undefined : fit"), "a double-click while drawing does not refit the plan");
  assert.ok(p.includes("`Drawn boundary ${boundaries.length + 1}`"), "the default name is project data: English");
  // found live: the store has no setNotices ('F is not a function' on Save): the area is said on the plan itself
  assert.ok(p.includes('setDrawNote(tr("Added \\"{name}\\" to Boundaries: {ha} ha."'));
  assert.ok(p.includes("setNotices?.((p) => [...p, failedNotice("), "the #3491 error path no longer throws either (a failedNotice since #5288)");
});
