// TASKS.csv #5004 (Codex audit 33, GS-351) — a structure import whose coordinates go through a conversion (the mine grid's tie, a local grid's tie,
// a reprojection) left a row whose conversion failed in the set with its FILE coordinates, beside converted rows: saved as project coordinates.
// Each branch now converts through convertEach: a row that fails is left out and named (its station, else its file coordinates), and the notice
// says how many. Synthetic rows.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { convertEach } from "../src/lib/mapStructures.js";

const rows = () => [{ x: 500100, y: 6100100, dipDir: 90, station: "ST-01" }, { x: 1e9, y: 1e9, dipDir: 90, station: "" }];
const conv = (r) => { if (r.x > 1e8) return false; r.x += 1; r.y += 1; return true; };

test("one valid and one failed point: the failed one is left out and named, the valid one converted", () => {
  const r = convertEach(rows(), conv);
  assert.deepEqual(r.rows.map((q) => [q.x, q.y, q.station]), [[500101, 6100101, "ST-01"]]);
  assert.deepEqual(r.failed, ["1000000000, 1000000000"]);
  const named = convertEach([{ x: 1e9, y: 1e9, station: "ST-09" }], conv);
  assert.deepEqual([named.rows.length, named.failed], [0, ["ST-09"]]);
});

test("wired: the mine grid, the tie and the reprojection branches all convert through convertEach, and the notice counts what was left out", () => {
  const m = readFileSync(new URL("../src/components/SurfaceMappingPanel.jsx", import.meta.url), "utf8");
  assert.equal((m.match(/= convertEach\(out\.rows, \(r\) => \{/g) || []).length, 3);
  assert.match(m, /unconverted\.length \? tr\(" \{n\} not converted: \{rows\}\."/);
  assert.doesNotMatch(m, /out\.rows\.forEach\(\(r\) => \{\n\s*const (x0 = r\.x, y0 = r\.y, (\[x, y\] = T|t = fileToLocal)|t = reprojectXY)/);
});
