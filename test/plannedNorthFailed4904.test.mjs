// TASKS.csv #4904 (Codex audit 27, GS-256) — a bearing that could not be converted went in unchanged, and the notice said every angle was converted
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { holesToGrid } from "../src/lib/plannedImport.js";

const hole = (name, x, extra = {}) => ({ name, x, y: 0, z: 0, azimuth: 90, dip: -60, length: 100, ...extra });

test("a hole with no conversion is not taken as grid north", () => {
  const offsetAt = (x) => { if (x === 2) return null; if (x === 3) throw new Error("no model"); return { offset: 2 }; };
  const r = holesToGrid([hole("A", 1), hole("B", 2), hole("C", 3), hole("V", 2, { dip: -90 }), hole("W", 2, { dip: -90, drift: 1 })], "true", "2026-12-14", offsetAt);
  assert.deepEqual(r.holes.map((h) => [h.name, h.azimuth]), [["A", 92], ["V", 90]]);
  assert.deepEqual(r.failed.map((h) => h.name), ["B", "C", "W"]); // W bends: its azimuth is used
});

test("Import CSV names what it left out and claims a conversion only for what it converted", () => {
  const p = fs.readFileSync("src/components/PlannedHoleParts.jsx", "utf8");
  assert.ok(p.includes('tr("Not added, unconverted: {list}."'));
  assert.match(p, /northNote = holes\.length \? " " \+ tr\("Azimuths read as \{ref\} and converted/);
});
