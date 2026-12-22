// TASKS.csv #5316 (numbers review, finding 4) — where results overlap, each one is cut before they are averaged, as Best intercepts does (#5030):
// 20 and 2 g/t over the same metres with a top cut of 10 are 6 g/t, not 10.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compositeDownhole, rawSampleIntervals, capAudit, computeBestIntercepts } from "../src/lib/geochem.js";

const mk = (from, to, v, hole_id = "h") => ({ hole_id, from, to, values: { Au: v } });
const U = { Au: "ppm" };
// 0-2 m assayed twice (20 and 2), 2-4 m once
const overlapping = () => [mk(0, 2, 20), mk(0, 2, 2), mk(2, 4, 1)];
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} against ${b}`);

test("composites cut each result before averaging", () => {
  const [c] = compositeDownhole(overlapping(), "Au", "ppm", U, { length: 2, capValue: 10 });
  near(c.avgGrade, 6, "0-2 m");
});

test("raw sample intervals cut each result before averaging", () => {
  const { intervals } = rawSampleIntervals(overlapping(), "Au", "ppm", U, { capValue: 10 });
  near(intervals[0].avgGrade, 6, "0-2 m");
  near(intervals[1].avgGrade, 1, "2-4 m");
});

test("the top-cut audit counts the metal that cut removes", () => {
  const a = capAudit(overlapping(), "Au", "ppm", U, 10);
  near(a.metalBefore, 11 * 2 + 1 * 2, "before");
  near(a.metalAfter, 6 * 2 + 1 * 2, "after");
  assert.equal(a.nSamples, 2);
  assert.equal(a.nCapped, 1);
  near(a.lenCapped, 2, "capped metres");
});

test("a result above the cut counts as capped even when the average of the overlap is under it", () => {
  const rows = [mk(0, 2, 16), mk(0, 2, 2)]; // average 9, cut 10
  near(rawSampleIntervals(rows, "Au", "ppm", U, { capValue: 10 }).intervals[0].avgGrade, 6, "grade");
  const a = capAudit(rows, "Au", "ppm", U, 10);
  assert.equal(a.nCapped, 1);
  near(a.pctMetalRemoved, (100 * 3) / 9, "share removed");
});

test("the tools agree with Best intercepts, and a domain cap works the same way", () => {
  const rows = overlapping();
  const [best] = computeBestIntercepts(rows, "Au", "ppm", U, { cutoff: 3, minLength: 0, maxInternalDilution: 0, topCut: 10 });
  near(best.cutGrade, 6, "Best intercepts");
  const [c] = compositeDownhole(rows, "Au", "ppm", U, { length: 2, capByDomain: { ore: 10 }, domainRows: [{ hole_id: "h", from: 0, to: 4, value: "ore" }] });
  near(c.avgGrade, 6, "domain cap");
});

test("without a cut, or without overlaps, nothing changes", () => {
  near(compositeDownhole(overlapping(), "Au", "ppm", U, { length: 2 })[0].avgGrade, 11, "uncut");
  near(compositeDownhole([mk(0, 2, 20)], "Au", "ppm", U, { length: 2, capValue: 10 })[0].avgGrade, 10, "one result");
  assert.equal(capAudit([mk(0, 2, 20)], "Au", "ppm", U, null).metalAfter, 40);
});
