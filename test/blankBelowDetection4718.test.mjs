// TASKS.csv #4718 — a blank reported below detection is judged by its bound, not by the half-limit stored for statistics: under the threshold it
// passes, above it nothing can be said ("unresolved"), in drill and surface QA/QC alike. Synthetic.
import test from "node:test";
import assert from "node:assert/strict";
import { blankRows } from "../src/lib/qaqc.js";
import { blankResults } from "../src/lib/surfaceQaqc.js";
import { qaqcBlankRows } from "../src/lib/analysisExports.js";
import { surfaceQaqcRows } from "../src/lib/tableExports.js";

const units = { Au: "ppm" };
const reading = (text) => (text.startsWith("<") ? { v: Number(text.slice(1)) / 2, below: true } : { v: Number(text), below: false });
const drill = (text, limit) => { const r = reading(text); return blankRows([{ hole_id: "BLK-1", from: 0, to: 1, sample_type: "blank", values: { Au: r.v }, ...(r.below ? { qualifiers: { Au: "<" } } : {}) }], "Au", units, limit)[0]; };
const surface = (text, limit) => { const r = reading(text); return blankResults([{ kind: "blank", sample_id: "B1", values: { Au: r.v }, ...(r.below ? { bdl: ["Au"] } : {}) }], "Au", units, limit)[0]; };
const verdict = (failed, row) => (row.unresolved ? "unresolved" : failed ? "fail" : "pass");

test("the same verdict in both", () => {
  for (const [text, expected] of [["<0.004", "pass"], ["<0.02", "pass"], ["0.01", "pass"], ["0.03", "fail"], ["<1", "unresolved"], ["<0.03", "unresolved"]]) {
    const d = drill(text, 0.02), s = surface(text, 0.02);
    assert.equal(verdict(d.flagged, d), expected, `drill ${text}`);
    assert.equal(verdict(s.fails, s), expected, `surface ${text}`);
  }
});

test("without a threshold nothing is judged", () => {
  assert.equal(drill("<1", null).unresolved, undefined);
  assert.equal(surface("<1", null).unresolved, undefined);
});

test("exports keep the qualifier and list unresolved blanks apart from failures", () => {
  assert.deepEqual(qaqcBlankRows([drill("<1", 0.02)], "Au", 0.02)[0], { hole_id: "BLK-1", from: 0, to: 1, Au: 0.5, qualifier: "<1", threshold: 0.02, flagged: "can't be judged" });
  const rows = surfaceQaqcRows({ batches: [], stds: [], pairs: [], blanks: [surface("<1", 0.02), surface("0.03", 0.02), surface("<0.004", 0.02)], symbol: "Au", unit: "ppm", blankLimit: 0.02 });
  assert.deepEqual(rows.map((r) => [r.value, r.result]), [["<1", "can't be judged"], [0.03, "over limit"]]);
});
