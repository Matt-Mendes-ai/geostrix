// TASKS.csv #5854 — "Add the logged bases" took them from the list of logged tops: a hole that starts in the unit gave no base, and nothing said so
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { codedRuns, basesForCode } from "../src/lib/modellingCodes.js";
import { seedPicksFromTops } from "../src/lib/explicitUnits.js";

const log = (hole_id, ...units) => units.map(([from, to, value]) => ({ hole_id, from, to, value }));
const rows = [
  ...log("H1", [0, 8, "CLAY"], [8, 13, "GRAVEL"]), // starts in it: a base, no top
  ...log("H2", [0, 1, "SOIL"], [1, 8, "CLAY"], [8, 13, "GRAVEL"]), // the pair is the base's own, not SOIL | CLAY
  ...log("H3", [0, 5, "SAND"], [5, 20, "CLAY"]), // ends in it
  ...log("H4", [0, 5, "CLAY"], [7, 20, "GRAVEL"]), // a gap under it
  ...log("H5", [0, 5, "CLAY"], [5, 6, "DYKE"], [6, 9, "CLAY"], [9, 20, "GRAVEL"]), // on a dyke, then a real base
  ...log("H6", [0, 5, "CLAY"], [5, 20, "DYKE"]), // on a dyke only
  ...log("H7", [0, 5, "CLAY"], [5, 9, "GRAVEL"], [9, 12, "CLAY"], [12, 20, "SAND"]), // two bases: the shallowest
  ...log("H8", [0, 5, "CLAY"], [5, 20, "SOIL"]), // a younger unit under it, by the order in Modelling codes
  ...log("H9", [0, 5, "SAND"]), // never logs it
];
const mc = { codes: [{ name: "SOIL", role: "stratigraphic", order: 1 }, { name: "CLAY", role: "stratigraphic", order: 2 }, { name: "GRAVEL", role: "stratigraphic", order: 3 }, { name: "DYKE", role: "intrusion", order: null }], assign: {}, ties: [] };
const find = (codes) => basesForCode(codedRuns(rows, codes, () => null), "CLAY", codes, (n) => (n === "DYKE" ? "intrusion" : "stratigraphic"));

test("each hole gives its own base with the base's own pair of codes; a hole with none is counted once, with why", () => {
  const { bases, leftOut } = find(mc);
  assert.deepEqual(bases.map((b) => [b.hole_id, b.md, b.above, b.below]), [["H1", 8, "CLAY", "GRAVEL"], ["H2", 8, "CLAY", "GRAVEL"], ["H5", 9, "CLAY", "GRAVEL"], ["H7", 5, "CLAY", "GRAVEL"]]);
  assert.deepEqual(leftOut, { holeEnd: 1, gap: 1, belowRole: 1, younger: 1 });
  assert.equal(find(null).bases.find((b) => b.hole_id === "H8").below, "SOIL", "with no order set, the log is taken as it stands");
});

test("the picks carry that pair; the panel seeds from the bases and says the holes left out", () => {
  const r = seedPicksFromTops([], find(mc).bases, (h, md) => [0, 0, -md], (i) => `n${i}`);
  assert.deepEqual([r.picks[1].hole_id, r.picks[1].above, r.picks[1].below], ["H2", "CLAY", "GRAVEL"]);
  const p = readFileSync(new URL("../src/components/ExplicitSurfacePanel.jsx", import.meta.url), "utf8");
  assert.match(p, /seedPicksFromTops\(def\.picks, seedInfo\.bases,/); assert.match(p, /noBase \? tr\("Added \{n\} pick\(s\) at the logged bases of \{unit\}; no base in \{m\} hole\(s\): \{why\}\."/); // the first sentence: the only one the panel shows
  assert.match(p, /seedInfo\.bases\.some\(\(t\) => !pickedHoles\.has\(t\.hole_id\)\) && <button onClick=\{seedBases\}/);
});
