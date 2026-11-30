// TASKS.csv #4219 (Kendal review) — the guided Alteration halo proposed the rarest code on a three-way tie ('CHL is logged in 5 holes, more than any other
// alteration.' while EP and WM were logged in the same 5 holes over far more metres). A tie on holes goes to the most logged metres, and is said as a tie.
// Synthetic log.
import test from "node:test";
import assert from "node:assert/strict";
import { ALTERATION } from "../src/modules/viewer/guided/guidedTools.js";
import { guidedCtx } from "../src/modules/viewer/guided/guidedRun.js";

const holes = ["DH-23-001", "DH-23-002", "DH-23-003", "DH-23-004", "DH-23-005"];
const rows = holes.flatMap((h) => [
  { hole_id: h, from: 0, to: 2, value: "CHL" },
  { hole_id: h, from: 2, to: 60, value: "EP" },
  { hole_id: h, from: 60, to: 100, value: "WM" },
]);

test("#4219 a tie on holes goes to the most logged metres, said as a tie", () => {
  const ctx = guidedCtx({ layers: { alt: rows } }, () => []);
  assert.deepEqual(ALTERATION.choices(ctx), ["EP", "WM", "CHL"]);
  assert.deepEqual(ALTERATION.suggest(ctx), { value: "EP", reason: null }); // a tie: no reason (the Grade card's rule, #4179); EP first by its 290 m
});

test("#4219 a code in more holes still wins, with the old reason", () => {
  const ctx = guidedCtx({ layers: { alt: [...rows.filter((r) => r.value !== "EP" || r.hole_id !== "DH-23-005"), { hole_id: "DH-23-006", from: 0, to: 1, value: "CHL" }] } }, () => []);
  assert.deepEqual(ALTERATION.suggest(ctx), { value: "CHL", reason: "CHL is logged in 6 holes, more than any other alteration." });
});
