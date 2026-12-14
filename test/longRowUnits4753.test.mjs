// TASKS.csv #4753 — a long-format assay file states a unit on each row. Only three column names and a few spellings were read; anything else was
// silently taken as the column's unit (Cu 4000 µg/g stored as 4000 %, Au 500 ppb under 'Unit_Code' as 500 ppm). Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { pivotLongAssays } from "../src/lib/longAssays.js";
import * as long from "../src/lib/longAssays.js";
import { readAssayCell } from "../src/lib/geochem.js";
import { needsUnit } from "../src/lib/assayCells.js";

const table = (unitHeader, list) => {
  const headers = ["hole_id", "from", "to", "analyte", "value", unitHeader];
  return { headers, rows: list.map(([from, analyte, value, unit]) => Object.fromEntries(headers.map((h, i) => [h, ["H1", from, from + 1, analyte, value, unit][i]]))) };
};
const column = (pv, name) => pv.rows.map((r) => r[name]);
const pivot = (t) => pivotLongAssays(t.rows, t.headers, () => "ppm");

for (const unitHeader of ["unit", "Units", "Unit_Code", "result_unit", "Unit of Measure"]) {
  test(`#4753 the '${unitHeader}' column is the unit column`, () => {
    const pv = pivot(table(unitHeader, [[0, "Au", 500, "ppb"], [1, "Au", 2, "g/t"], [2, "Au", 700, "ppb"]]));
    assert.deepEqual(pv.headers, ["hole_id", "from", "to", "Au_ppb"]);
    assert.deepEqual(column(pv, "Au_ppb"), [500, 2000, 700]);
  });
}

test("#4753 mass units are converted per row: ug/kg, ng/g, µg/g, mg/kg", () => {
  const pv = pivot(table("unit", [
    [0, "Au", 500, "ppb"], [1, "Au", 300, "ug/kg"], [2, "Au", 200, "ng/g"], [3, "Au", "<5", "µg/kg"],
    [0, "Cu", 1.2, "%"], [1, "Cu", 2, "wt%"], [2, "Cu", 4000, "µg/g"], [3, "Cu", 5000, "mg/kg"],
  ]));
  assert.deepEqual(column(pv, "Au_ppb"), [500, 300, 200, "<5"]);
  assert.deepEqual(column(pv, "Cu_ppm"), [12000, 20000, 4000, 5000]); // two rows in %, two in ppm: a tie, so the usual unit
});

test("#4753 a unit GeoStrix does not read is never taken as the column's unit: the cell stays text, which the import lists as not read", () => {
  const pv = pivot(table("unit", [[0, "Au", 1, "ppm"], [1, "Au", 0.5, "oz/t"], [2, "Au", "<0.01", "oz/t"], [3, "Au", 2, "g/t"], [0, "Cu", 3, "%"], [1, "Cu", 7, "kg/t"]]));
  assert.deepEqual(column(pv, "Au_ppm"), [1, "0.5 oz/t", "<0.01 oz/t", 2]);
  assert.deepEqual(column(pv, "Cu_pct"), [3, "7 kg/t", undefined, undefined]);
  for (const cell of ["0.5 oz/t", "<0.01 oz/t", "7 kg/t"]) assert.equal(readAssayCell(cell).kind, "bad_text", cell);
});

test("#4753 an element stated only in an unread unit keeps it in the column name, so the dialog asks (as for a header, #4673)", () => {
  const pv = pivot(table("unit", [[0, "Au", 0.5, "oz/t"], [1, "Au", "<0.01", "OZ/T"], [2, "Au", 1.5, ""]]));
  assert.deepEqual(pv.headers, ["hole_id", "from", "to", "Au_oz/t"]);
  assert.deepEqual(column(pv, "Au_oz/t"), [0.5, "<0.01", 1.5]);
  assert.ok(needsUnit({ header: "Au_oz/t" }));
});

test("#4753 a readable result of the same sample is preferred to one in an unread unit; no unit stated means the column's", () => {
  const pv = pivot(table("unit", [[0, "Au", 0.02, "oz/t"], [0, "Au", 650, "ppb"], [1, "Au", 700, "-"], [2, "Au", 800, "N/A"]]));
  assert.deepEqual(column(pv, "Au_ppb"), [650, 700, 800]);
});

test("#4753 the hand-mapped long path (hole / from / to under other names): each value is brought to its element's one unit", () => {
  const headers = ["Drillhole", "Top", "Base", "analyte", "value", "unit"];
  const rows = [["Au", 500, "ppb"], ["Au", 2, "g/t"], ["Au", "<0.005", "ppm"], ["Au", -999, "ppm"], ["Au", "BDL", "ppm"], ["Au", 0.5, "oz/t"], ["Cu", 4000, "µg/g"], ["Cu", 1.5, "%"], ["Cu", 2, "%"]]
    .map(([analyte, value, unit], i) => ({ Drillhole: "H1", Top: i, Base: i + 1, analyte, value, unit }));
  const out = long.longRowsInOneUnit(rows, headers, (a) => a, () => "ppm");
  assert.equal(out.unitOf.get("Au"), "ppm");
  assert.equal(out.unitOf.get("Cu"), "%");
  assert.deepEqual(out.rows.map((r) => r.value), [0.5, 2, "<0.005", -999, "BDL", "0.5 oz/t", 0.4, 1.5, 2]);
  assert.equal(out.rows[0].Drillhole, "H1");
  assert.equal(rows[0].value, 500, "the input is left as it was");
  // an element stated only in an unread unit is left as text too: this dialog has no column name to ask about
  const oz = long.longRowsInOneUnit([{ Drillhole: "H1", Top: 0, Base: 1, analyte: "Ag", value: 3, unit: "oz/t" }], headers, (a) => a, () => "ppm");
  assert.equal(oz.rows[0].value, "3 oz/t");
  // without a unit column nothing changes
  const plain = long.longRowsInOneUnit(rows, headers.slice(0, 5), (a) => a, () => "ppm");
  assert.equal(plain.rows, rows);
  assert.equal(plain.unitOf.size, 0);
});

// found by an independent repro: with as many ppm as ppb rows, the column took the first one met, so a row with no unit was read 1000x apart
// depending on the order of the file
test("#4753 a tie between units is not decided by the order of the file: the element's usual unit", () => {
  const two = [[0, "Au", 2, "ppm"], [1, "Au", 500, "ppb"]];
  for (const list of [two, [...two].reverse()]) {
    const t = table("unit", [...list, [2, "Au", 3, ""]]);
    for (const usual of ["ppm", "ppb"]) {
      const at = (pv, from) => pv.rows.find((r) => Number(r.from) === from);
      const pv = pivotLongAssays(t.rows, t.headers, () => usual), k = usual === "ppm" ? 1 : 1000;
      assert.deepEqual(pv.headers, ["hole_id", "from", "to", `Au_${usual}`]);
      assert.deepEqual([0, 1, 2].map((f) => at(pv, f)[`Au_${usual}`]), [2 * k, 0.5 * k, 3]);
      const one = long.longRowsInOneUnit(t.rows, t.headers, (a) => a, () => usual);
      assert.equal(one.unitOf.get("Au") || usual, usual);
      assert.deepEqual([0, 1, 2].map((f) => Number(at(one, f).value)), [2 * k, 0.5 * k, 3]);
    }
  }
});
