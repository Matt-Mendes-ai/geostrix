// TASKS.csv #5023 (Codex audit 34, GS-369) — true width across a bend is the distance between the two contacts along the plane's normal
import test from "node:test";
import assert from "node:assert/strict";
import { holeDirectionOverInterval, trueWidthForIntercept } from "../src/lib/trueWidth.js";
import { diluteIntercepts } from "../src/lib/miningWidthIntercepts.js";
import { near } from "./helpers/interceptRef.mjs";

// 3 m flat towards the east, then 4 m straight down; the body is horizontal
const bend = [{ md: 0, x: 0, y: 0, z: 0 }, { md: 3, x: 3, y: 0, z: 0 }, { md: 7, x: 3, y: 0, z: -4 }];

test("#5023 0-7 m through the bend is 4 m true, not 0.8 x 7 = 5.6", () => {
  const r = trueWidthForIntercept(bend, 0, 7, 90, 0);
  assert.ok(near(r.trueWidth, 4) && near(r.factor, 4 / 7), JSON.stringify(r));
  const [d] = diluteIntercepts([{ hole_id: "H1", from: 0, to: 7, length: 7, avgGrade: 2 }], new Map([["H1", bend]]), { dipDeg: 0, dipDirDeg: 90 });
  assert.ok(near(d.trueWidthM, 4), String(d.trueWidthM));
});

test("#5023 a straight stretch is as before", () => {
  assert.ok(near(trueWidthForIntercept(bend, 4, 6, 90, 0).trueWidth, 2));
  assert.ok(near(trueWidthForIntercept(bend, 1, 2, 90, 0).trueWidth, 0));
});

test("#5023 the direction over an interval running past the trace is that of the part on it; #5563 it gets no width", () => {
  assert.ok(near(holeDirectionOverInterval(bend, 5, 9).z, -1));
  assert.equal(trueWidthForIntercept(bend, 5, 9, 90, 0), null);
  assert.equal(trueWidthForIntercept(bend, 8, 9, 90, 0), null);
});
