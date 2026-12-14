// TASKS.csv #4789 — a dip quadrant at right angles to both sides of the strike (N for a north-south strike... or 180) picks neither: the row is read
// by the strike rule and named for checking. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseStructureRows } from "../src/lib/mapStructures.js";

const cols = { x: "x", y: "y", dip: "dip", strike: "strike", dipQuad: "q", station: "id" };
const read = (strike, q, extra) => parseStructureRows([{ id: "R1", x: 1, y: 1, dip: 40, strike, q }], { ...cols, ...extra });

test("#4789 either encoding of a north-south strike with quadrant N: the same plane, flagged, not picked by rounding", () => {
  for (const [strike, q] of [[0, "N"], [180, "N"], [0, "S"], [180, "S"], [90, "E"], [270, "W"], [3, "N"]]) {
    const o = read(strike, q);
    assert.deepEqual([o.fromQuadrant, o.quadrantTie, o.derivedFromStrike], [0, 1, 1], `${strike} ${q}`);
    assert.deepEqual(o.tieNames, ["R1"]);
    assert.equal(o.rows[0].dipDir, (strike + 90) % 360);
  }
  assert.equal(read(0, "N", { strikeRule: "lhr" }).rows[0].dipDir, 270);
});

test("#4789 quadrants that do pick a side are read as before", () => {
  for (const [strike, q, dir] of [[0, "E", 90], [0, "W", 270], [180, "E", 90], [180, "W", 270], [10, "N", 280], [45, "NW", 315], [45, "SE", 135]]) {
    const o = read(strike, q);
    assert.deepEqual([o.fromQuadrant, o.quadrantTie, o.rows[0].dipDir], [1, 0, dir], `${strike} ${q}`);
  }
});

test("#4789 the import notice says which rows to check, in every language", () => {
  const s = readFileSync(new URL("../src/components/SurfaceMappingPanel.jsx", import.meta.url), "utf8");
  const k = " Quadrant along strike: check {rows}.";
  assert.ok(s.includes(`tr(${JSON.stringify(k)}`));
  for (const l of ["es", "pt", "fr", "ar"]) assert.ok(JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"))[k], l);
});
