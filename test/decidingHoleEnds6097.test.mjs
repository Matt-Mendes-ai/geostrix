// TASKS.csv #6097 to #6100 (Codex's blind review of v0.2.49) — the deciding hole at its ends and where a model has nothing: the text named rock where there was no model, a run at the toe passed the
// 10 m limit by a step that is not in the hole, the entropy counted that step too, and "None decides." read as if the ground were understood. SYNTHETIC models: 2 m cells down one vertical hole.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { decide, scoreHole, blockSampler, cellsSampler, entropyScoreHole, profileHole, unitColumn, columnText } from "../src/lib/drillPlanner/decidingHole.js";

const N = 101, hole = (length, id = "t") => ({ id, length, trace: [{ md: 0, x: 0, y: 0, z: 200 }, { md: length, x: 0, y: 0, z: 200 - length }] });
// f(depth of the cell) -> 0 none, 1 Host, 2 Sheet; the cells' middles at 0, 2, 4 ... m down, where the hole is read
const block = (f) => ({ origin: { x: -1, y: -1, z: -1 }, dims: [1, 1, N], cell: [2, 2, 2], units: ["Host", "Sheet"], codes: Array.from({ length: N }, (_, k) => f(200 - 2 * k)) });
const spec = (f) => ({ type: "block", block: block(f) }), score = (a, b, L) => scoreHole(hole(L), blockSampler(block(a)), blockSampler(block(b)));
const host = () => 1, sheetIn = (from, to = 1e9) => (d) => (d >= from && d < to ? 2 : 1);
const columns = (f, L = 150) => columnText(unitColumn(profileHole(hole(L), blockSampler(block(f)), blockSampler(block(host))), "a"));

test("#6097 the stretches with no model are named: before, between and after; the same unit on both sides of a gap stays two runs", () => {
  assert.equal(columns((d) => (d < 30 ? 1 : d < 90 ? 2 : 0)), "Host 0-30, Sheet 30-90, not modelled 90-150", "it said Sheet 30-150");
  assert.equal(columns((d) => (d < 40 ? 0 : 1)), "not modelled 0-40, Host 40-150", "it said Host 0-150");
  assert.equal(columns((d) => (d < 40 || d >= 80 ? 1 : 0)), "Host 0-40, not modelled 40-80, Host 80-150");
  assert.equal(columns((d) => (d < 40 ? 1 : d < 80 ? 0 : 2)), "Host 0-40, not modelled 40-80, Sheet 80-150");
  assert.equal(columns(() => 0), "not modelled 0-150"); assert.equal(columns(host), "Host 0-150");
  assert.equal(columns((d) => (d < 146 ? 1 : 2), 147), "Host 0-146, Sheet 146-147");
  assert.equal(columns((d) => (d < 150 ? 1 : 2)), "Host 0-150", "a unit that starts at the toe is not in the hole");
  assert.equal(columnText([{ name: "Host", from: 0, to: 10 }, { name: null, from: 10, to: 20 }], "non modélisé"), "Host 0-10, non modélisé 10-20", "the card says it in the page's language");
});
test("#6097 a collar on the top face of the model is in the model", () => {
  const b = { ...block(host), origin: { x: -1, y: -1, z: -2 } }, s = blockSampler(b); // its top at 200, the collar's elevation
  assert.deepEqual([s.at(0, 0, 200), s.at(1, 1, 200), s.at(0, 0, 200.01), s.at(0, 0, -2), s.at(0, 0, -2.01)], ["Host", "Host", null, "Host", null]);
  assert.equal(columnText(unitColumn(profileHole(hole(150), s, s), "a")), "Host 0-150");
});
test("#6097 the best holes carry both: the English text for the notes and the runs for the card; the metres with no model still count for nothing", () => {
  const [r] = decide({ mode: "pair", a: spec((d) => (d < 90 ? 1 : 0)), b: spec((d) => (d < 30 ? 1 : d < 90 ? 2 : 0)), candidates: [hole(150)] });
  assert.equal(r.a, "Host 0-90, not modelled 90-150"); assert.equal(r.b, "Host 0-30, Sheet 30-90, not modelled 90-150");
  assert.deepEqual(r.columns.b, [{ name: "Host", from: 0, to: 30 }, { name: "Sheet", from: 30, to: 90 }, { name: null, from: 90, to: 150 }]);
  assert.deepEqual([r.metres, r.decidesBy, r.score], [60, 90, 0.4]);
});

test("#6098 a run at the toe is cut to the hole first, then held to the limit; the metres are the cut run's", () => {
  for (const [m, counts] of [[8, false], [10, true], [12, true]]) for (const L of [100, 150]) {
    const toe = score(host, sheetIn(L - m), L), mid = score(host, sheetIn(60, 60 + m), L);
    assert.equal(toe.metres, counts ? m : 0, `${m} m at the toe of ${L} m`); assert.equal(mid.metres, toe.metres, "as much as the same run mid-hole"); assert.equal(toe.decidesBy, counts ? L : null);
  }
  for (const [L, from] of [[147, 138], [147, 136], [148, 140], [148, 138], [149, 140], [149, 138], [151, 142], [151, 140]]) { // 8 to 11 m, in lengths the 2 m step does not divide too
    const m = L - from, r = score(host, sheetIn(from), L); assert.deepEqual([r.metres, r.runs], m >= 10 ? [m, [{ from, to: L }]] : [0, []], `${m} m at the toe of ${L} m`);
  }
  for (const L of [147, 148, 149, 150, 151]) { const r = score(host, () => 2, L); assert.equal(r.metres, L); assert.equal(r.score, 1, `all of ${L} m: 100 %, never more`); }
});

test("#6099 one bit everywhere is one bit per metre, at any length", () => {
  const H = cellsSampler(Array.from({ length: N }, (_, i) => ({ x: 0, y: 0, z: 2 * i, dx: 2, dy: 2, dz: 2, value: 1 })), null);
  for (const L of [1, 2, 99, 100, 101, 147, 149, 150, 150.5]) { const r = entropyScoreHole(hole(L), H); assert.ok(Math.abs(r.metres - L) < 1e-9 && Math.abs(r.score - 1) < 1e-12, `${L} m: ${r.metres}`); }
});
