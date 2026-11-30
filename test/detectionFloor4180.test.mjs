// TASKS.csv #4180 / #4190 — measured results AT the detection limit were read as 'half a limit substituted' (the limit doubled, the share counted over flagged + measured), in every
// tool that reads the floor (fileCensoring is the root; floorOf, Grade stats, Thresholds, Data QC, Identify, Calc. element and the import notice read it). Synthetic rows only.
import test from "node:test";
import assert from "node:assert/strict";
import { fileCensoring, fileCeiling, censoringCeiling } from "../src/lib/qaqc.js";
import { floorOf, floorElements, floorInputs } from "../src/lib/floorShare.js";
import { floorOfElement, floorWord } from "../src/lib/viewer/identify.js";
import { assayImportFindings } from "../src/lib/assayImportFindings.js";
import { resultText, lowestFlaggedLimit } from "../src/lib/detectionLimit.js";

// Li: '<10' on 437 rows (stored 5), a measured 10 on 771 rows, the rest higher steps (ICP results come in steps of the limit)
const mk = (sym, flagged, flagStored, atLimit, limit, above = []) => {
  const rows = [];
  for (let i = 0; i < flagged; i++) rows.push({ values: { [sym]: flagStored }, qualifiers: { [sym]: "<" } });
  for (let i = 0; i < atLimit; i++) rows.push({ values: { [sym]: limit } });
  above.forEach((v, i) => rows.push({ values: { [sym]: v + i * 0.001 } }));
  return rows;
};
const li = mk("Li", 437, 5, 771, 10, Array.from({ length: 12 }, (_, i) => 20 + i * 10));

test("#4180 results measured AT the flagged limit are results, not a floor (the limit is not doubled)", () => {
  const c = fileCensoring(li, "Li", "ppm", {});
  assert.equal(c.floor, null);
  assert.equal(floorOf(li, "Li"), null);
  assert.equal(floorOfElement(li, "Li"), null, "Identify: no 'likely half a detection limit' on a 10 ppm result");
});

test("#4180 the floor guess stays where the file has no flags, and for half limits typed BELOW the flagged limit", () => {
  const noFlags = mk("Au", 0, 0, 0, 0, []).concat(Array.from({ length: 40 }, () => ({ values: { Au: 0.0005 } })), Array.from({ length: 60 }, (_, i) => ({ values: { Au: 0.01 + i * 0.001 } })));
  assert.ok(fileCensoring(noFlags, "Au", "ppm", {}).floor, "no flags: the substituted half limit is still found");
  // Pb: 116 typed 1 (half of a limit of 2) beside rows flagged '<2' (stored 1) and measured steps above
  const pb = [...Array.from({ length: 116 }, () => ({ values: { Pb: 1 } })), ...Array.from({ length: 30 }, () => ({ values: { Pb: 1 }, qualifiers: { Pb: "<" } })), ...Array.from({ length: 80 }, (_, i) => ({ values: { Pb: 4 + i } }))];
  const f = fileCensoring(pb, "Pb", "ppm", {}).floor;
  assert.ok(f && f.floor === 1 && f.dl === 2, "typed half limits below the flagged limit 2 are still found");
});

test("#4180 the flagged limit is read once: the lowest limit the file reported", () => {
  assert.equal(lowestFlaggedLimit(li, "Li", (s) => s.values.Li), 10);
  assert.equal(lowestFlaggedLimit([{ values: { X: 3 } }], "X", (s) => s.values.X), null);
  assert.equal(lowestFlaggedLimit([{ values: { X: 1 }, bdl: ["X"] }, { values: { X: 5 }, bdl: ["X"] }], "X", (s) => s.values.X), 2, "a surface sample's bdl list too");
});

test("#4180 Grade stats / Thresholds / Data QC / Anomaly score see the flagged share, not flagged + measured", () => {
  const found = floorElements(li, ["Li"], {}, 0.05);
  assert.equal(found.length, 1);
  assert.equal(found[0].kind, "flagged");
  assert.ok(Math.abs(found[0].share - 437 / li.length) < 1e-9, "35.8 % style: only the rows the lab flagged");
  assert.equal(found[0].dl, 10);
});

test("#4180 Calc. element: a flagged operand's half limits are counted as on the floor", () => {
  const rows = [
    ...Array.from({ length: 6 }, () => ({ values: { Cu: 100, As: 1 }, qualifiers: { As: "<" } })),   // As '<2'
    ...Array.from({ length: 4 }, () => ({ values: { Cu: 100, As: 2 } })),                            // As 2 measured
  ];
  const r = floorInputs(rows, "Cu + As", ["Cu", "As"], {});
  assert.deepEqual(r.inputs, [{ symbol: "As", n: 6 }], "the 6 flagged half limits, not the 4 measured 2 ppm");
  assert.equal(r.rows, 6);
  assert.equal(r.of, 10);
});

test("#4180 the import note: a maximum that is the column's own '<' limit is no upper reporting limit", () => {
  const b = mk("B", 40, 5, 13, 10, [12, 15]);     // '<10' x 40, a measured 10 x 13
  assert.equal(fileCeiling(b, "B", "ppm", {}), null);
  const f = assayImportFindings({ rows: b.map((r) => ({ ...r })), elements: [{ symbol: "B", header: "B" }], unitOf: () => "ppm" });
  assert.deepEqual(f.ceilings || [], [], "no 'round maximum' line for B");
  // with no flags the same shape IS a ceiling (the lab's '>' lost)
  const fe = Array.from({ length: 164 }, () => ({ values: { Fe: 15 } })).concat(Array.from({ length: 10 }, (_, i) => ({ values: { Fe: 3 + i } })));
  assert.ok(censoringCeiling(fe.map((r) => r.values.Fe)), "unflagged: still found");
  assert.ok(fileCeiling(fe, "Fe", "%", {}));
});

test("#4190 a '<' result reads '<limit' in the hover tip and the card's headline; Identify says no floor hint on a measured limit value", () => {
  const row = { values: { Mo: 0.5, Cu: 98 }, qualifiers: { Mo: "<" } };
  assert.equal(resultText(row, "Mo", String), "<1");
  assert.equal(resultText(row, "Cu", String), "98");
  assert.equal(floorWord(10, floorOfElement(li, "Li")), "");
});
