// TASKS.csv #5022 (Codex audit 34, GS-368) — a sample that leaves the section corridor and comes back is drawn and composited piece by piece
import test from "node:test";
import assert from "node:assert/strict";
import { clipAssayToRuns } from "../src/lib/sectionCorridor.js";
import { sectionIntercepts } from "../src/lib/sectionIntercepts.js";
import { row, sectionPoints } from "./helpers/interceptRef.mjs";

const clip = (rows, runs) => sectionPoints(rows).flatMap((p) => clipAssayToRuns(p, runs));

test("#5022 a 0-10 m sample with 0-1 and 9-10 m in the corridor is two 1 m pieces, each centred in its run", () => {
  const got = clip([row("H1", 0, 10, 3)], [[0, 1], [9, 10]]);
  assert.deepEqual(got.map((p) => [p.assay.from, p.assay.to, p.md]), [[0, 1, 0.5], [9, 10, 9.5]]);
});

test("#5022 separate runs are not joined into one intercept, even within the dilution length", () => {
  const got = clip([row("H1", 0, 3, 3)], [[0, 1], [2, 3]]);
  const list = sectionIntercepts(got, { cutoffs: { Au: 1 }, dilution: 2 });
  assert.deepEqual(list.map((c) => [c.hole_id, c.from, c.to, c.length]), [["H1", 0, 1, 1], ["H1", 2, 3, 1]]);
});

test("#5022 one run: the sample is clipped and composites with its neighbour as before", () => {
  const got = clip([row("H1", 0, 2, 3), row("H1", 2, 4, 3)], [[1, 4]]);
  assert.deepEqual(got.map((p) => [p.assay.from, p.assay.to]), [[1, 2], [2, 4]]);
  assert.deepEqual(sectionIntercepts(got, { cutoffs: { Au: 1 } }).map((c) => [c.from, c.to]), [[1, 4]]);
});
