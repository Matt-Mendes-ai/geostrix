// TASKS.csv #5027 (Codex audit 34, GS-373) — a hole whose only results are missing-value codes is not a barren control on the grade x thickness plan
import test from "node:test";
import assert from "node:assert/strict";
import { zeroControlHoles } from "../src/lib/accumulation.js";
import { row } from "./helpers/interceptRef.mjs";

const got = (rows, sym = "Au", hit = []) => [...zeroControlHoles(rows, sym, new Set(hit)).keys()];

test("#5027 -999 alone makes no control; a measured 0 and a result under the cut-off do", () => {
  assert.deepEqual(got([row("N1", 0, 1, -999)]), []);
  assert.deepEqual(got([row("Z1", 0, 1, 0), row("B1", 0, 1, 0.2)]), ["Z1", "B1"]);
  assert.deepEqual(got([row("H1", 0, 1, 5)], "Au", ["H1"]), []);
});

test("#5027 a code beside a real result does not move the control", () => {
  assert.deepEqual(zeroControlHoles([row("Z1", 0, 2, 0.1), row("Z1", 50, 52, -999)], "Au", new Set()).get("Z1"), [1, 1]);
});

test("#5027 a negative LOI is a measured value", () => {
  assert.deepEqual(got([{ hole_id: "L1", from: 0, to: 1, values: { LOI: -1.2 } }], "LOI"), ["L1"]);
});
