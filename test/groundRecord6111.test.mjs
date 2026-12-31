// TASKS.csv #6111 — a solid saved from Undrilled zones did not say which ground its air was cut with, so one made on a wrong ground (#6082) could not be told from a right one.
// Synthetic holes and solids only.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { groundRecord, collarVerdict, groundForWorker, collarSurface } from "../src/lib/collarHandOff.js";
import { undrilledZones } from "../src/lib/undrilledZones.js";
import { terrainGroundAt } from "../src/lib/viewer/geomath.js";
import { paramRows, comparedRows, inOneUnit } from "../src/lib/paramRows.js";
import { GROUND } from "../src/lib/paramNames.js";
import { diffParams } from "../src/lib/surfaceVersions.js";
import { provenanceLines } from "../src/lib/meshExport.js";
import { useDictionary } from "../src/lib/i18n.js";

const collars = (n, patch = () => ({})) => Array.from({ length: n }, (_, i) => ({ hole_id: `H${i}`, x: 100 * (i % 5), y: 100 * Math.floor(i / 5), z: 500, dip: 90, length: 100, ...patch(i) }));
const shown = (ground) => { const r = paramRows({ tool: "undrilled zones (#1139)", groundUsed: ground }).find((x) => x.key === "groundUsed"); return r ? `${r.label}: ${r.text}` : null; };
const of = (list) => groundRecord(null, collarVerdict(list, []));
// a box as a closed mesh
const box = (x0, x1, y0, y1, z0, z1) => ({ positions: Float64Array.from([x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1]), indices: Uint32Array.from([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]) });
const run = (groundAt) => undrilledZones({ solid: box(0, 200, 0, 200, 400, 600), traces: [[{ x: 900, y: 900, z: 500 }, { x: 900, y: 900, z: 400 }]], coverM: 20, cellM: 20, groundAt });

test("#6111 every ground the run can have is recorded, and read in the details", () => {
  assert.deepEqual(groundRecord({ name: "DEM 5 m" }, null), { from: "terrain", name: "DEM 5 m" }); assert.equal(shown(groundRecord({ name: "DEM 5 m" }, null)), "Ground: DEM 5 m");
  assert.equal(shown(groundRecord({}, null)), "Ground: Terrain");
  assert.deepEqual(of(collars(25)), { from: "collars", real: 25, of: 25 }); assert.equal(shown(of(collars(25))), "Ground: Collars: 25 of 25");
  assert.equal(shown(of(collars(25, (i) => (i < 2 ? { z: 0, zSuspect: true } : {})))), "Ground: Collars: 23 of 25"); // the fault of #6082: two at 0 m, left out
  const typed = of(collars(25, (i) => (i < 2 ? {} : { zAssumed: "fixed" }))); assert.deepEqual(typed, { from: "collars", real: 2, of: 25, typed: 23 }); assert.equal(shown(typed), "Ground: Collars: 2 of 25 · typed: 23");
  assert.equal(shown(of(collars(25, (i) => (i < 2 ? {} : { zAssumed: "zero", z: 0 })))), "Ground: No ground · Collars: 2 of 25");
  const ug = of(collars(25, () => ({ attrs: { "Hole Type": "UDDH" } }))); assert.deepEqual(ug, { from: "none", why: "underground" }); assert.equal(shown(ug), "Ground: No ground · Underground");
  assert.deepEqual(of([]), { from: "none" }); assert.equal(shown(of([])), "Ground: No ground");
});

test("#6111 a terrain that covers half of the solid: half of its blocks are recorded as without one; the volume is as before", () => {
  const elevations = new Float32Array(16).fill(500), t = { name: "Small DEM", bbox: [0, -50, 100, 250], gridW: 4, gridH: 4, elevations };
  const r = run((x, y) => terrainGroundAt(t, x, y));
  assert.ok(r.aboveGroundCells > 0 && r.noGroundCells > 0); // the west half is cut at 500 m, the east half is not cut
  assert.equal(r.noGroundCells, 500); assert.equal(r.unitCells, 750); // 5 x 10 columns of 10 blocks without a ground, 5 x 10 of 5 below it
  assert.equal(shown(groundRecord(t, null, r.noGroundCells / r.unitCells)), "Ground: Small DEM · no terrain: 66.7 %");
  assert.equal(groundRecord(t, null, 0.0001).noTerrainPct, 0.1); // never rounded to nothing
  const all = run(() => 500), none = run(null); assert.equal(all.noGroundCells, 0); assert.equal(none.noGroundCells, 0); assert.equal(none.aboveGroundCells, 0); assert.equal(all.unitCells, 500); assert.equal(none.unitCells, 1000);
});

test("#6111 the worker's ground is the recorded one", () => {
  const list = collars(25, (i) => (i < 2 ? { z: 0, zSuspect: true } : {})), g = groundForWorker(list, []), there = collarSurface(g.collars, g.survey);
  assert.deepEqual(groundRecord(null, there), of(list));
});

test("#6111 an older solid has no row; two runs on different grounds differ by it; the export says it in English in every language", () => {
  assert.equal(shown(undefined), null); for (const odd of [{ from: "moon" }, { from: "constructor" }, "terrain", 5, []]) assert.equal(shown(odd), null);
  const a = { tool: "undrilled zones (#1139)", groundUsed: groundRecord({ name: "DEM" }, null) }, b = { ...a, groundUsed: of(collars(25)) }, d = comparedRows(inOneUnit(a, b), diffParams(a, b));
  assert.deepEqual(d.changed.map((c) => [c.label, c.a, c.b]), [["Ground", "DEM", "Collars: 25 of 25"]]);
  for (const c of ["es", "pt", "fr", "ar"]) {
    const words = JSON.parse(fs.readFileSync(new URL(`../src/locales/${c}.json`, import.meta.url), "utf8")); assert.deepEqual(Object.values(GROUND).filter((k) => !(k in words)), [], c);
    useDictionary(c, words);
    try {
      const t = shown({ from: "none", real: 2, of: 25 }); assert.doesNotMatch(t, /Ground|Collars|\bof\b/, `${c}: ${t}`);
      assert.match(provenanceLines("S", b).join("\n"), /groundUsed = \{"from":"collars","real":25,"of":25\}/);
    } finally { useDictionary("en", null); }
  }
});

test("#6111 the pane keeps the record with the result of its run, and gives it to the solid (source pins)", () => {
  const p = fs.readFileSync(new URL("../src/components/UndrilledZonesPane.jsx", import.meta.url), "utf8");
  assert.match(p, /setResult\(\{ \.\.\.r, groundUsed: groundRecord\(terrain, made, r\.unitCells > 0 \? r\.noGroundCells \/ r\.unitCells : 0\)/);
  assert.match(p, /\.\.\.\(r\.groundUsed \? \{ groundUsed: r\.groundUsed \} : \{\}\)/);
});
