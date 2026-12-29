// TASKS.csv #5996 — "MGA55" in a GRID_ID column was taken for a local mine grid ("no CRS here places these collars on the map") while "MGA 55" was read as
// GDA94. Both name the grid and the zone, neither the datum: the CRS question lists the two, as it does for columns named MGA_E (#2495). Made-up rows.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { epsgFromGridName, gridFrameFromRows } from "../src/lib/crsFromColumns.js";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const rows = (...names) => names.map((g, i) => ({ HOLE: `A${i}`, GRID_ID: g }));
const frame = (...names) => gridFrameFromRows(["HOLE", "GRID_ID"], rows(...names));

test("MGA55, MGAZ55, GDA55 and MGA 55: one grid and zone, GDA2020 or GDA94", () => {
  for (const n of ["MGA55", "MGA 55", "MGA_55", "MGAZ55", "MGA Zone 55", "MGAZONE55", "mga55", "GDA55", "GDA 55"]) {
    const r = epsgFromGridName(n);
    assert.equal(r.local, undefined, n); assert.equal(r.epsg, undefined, n);
    assert.deepEqual(r.family, { grid: "MGA", datums: ["GDA2020", "GDA94"], zone: 55, codes: [7855, 28355] }, n);
  }
});

test("AMG55 and AMG 55: AGD84 or AGD66", () => {
  for (const n of ["AMG55", "AMG 55", "AMGZ55", "AGD55"]) assert.deepEqual(epsgFromGridName(n).family?.codes, [20355, 20255], n);
});

test("a datum that is said is kept, with or without a space; a zone only one datum has names it", () => {
  const cases = { MGA94_55: 28355, MGA9455: 28355, "MGA94 Z55": 28355, "GDA94 MGA55": 28355, "GDA2020 MGA55": 7855, MGA2020_55: 7855, AMG66_55: 20255, AMG8455: 20355, "AGD66 AMG55": 20255, MGA47: 7847 };
  for (const [n, e] of Object.entries(cases)) assert.equal(epsgFromGridName(n).epsg, e, n);
});

test("local names stay local; a zone no grid has, and a datum with no zone, name nothing", () => {
  for (const n of ["MINE", "WALLABY", "FISHCK", "PAN", "MGARD", "AMGOLD"]) assert.deepEqual(epsgFromGridName(n), { local: true }, n);
  for (const n of ["MGA 12", "GDA94", "AMG66", "MGA"]) { const r = epsgFromGridName(n); assert.ok(r.unknown && !r.family && !r.epsg, n); }
});

test("a column of MGA55 is one frame with its datum open; beside MGA94_55 it is GDA94; beside another zone, a mix", () => {
  const f = frame("MGA55", "MGA55", "MGA 55");
  assert.deepEqual([f.epsg, f.mixed, f.local, f.family?.codes], [null, false, false, [7855, 28355]]);
  const g = frame("MGA55", "MGA94_55");
  assert.deepEqual([g.epsg, g.mixed, g.family], [28355, false, undefined]);
  assert.deepEqual([frame("MGA55", "MGA54").mixed, frame("MGA55", "MGA54").family], [true, undefined]);
  assert.equal(frame("MGA55", "WALLABY").mixed, true);
  assert.equal(frame("WALLABY", "WALLABY").local, true);
});

test("the import hands that choice to the CRS question, with one short line; Maps > A file takes the project's datum when it is one of the two", () => {
  const u = read("src/modules/viewer/importPipelineImpl.js");
  assert.match(u, /const byCols = crsFamilyFromColumns\(\[xc, yc\]\.filter\(Boolean\)\), family = byCols \|\| frame\?\.family \|\| null;/);
  assert.match(u, /: zones\?\.zone \? tr\("\{file\}: \{col\} says \{name\}\."/);
  assert.match(read("src/components/ProjectCrsModal.jsx"), /family\.zone \? `\$\{family\.grid\} \$\{family\.zone\}`/);
  assert.match(read("src/modules/CartographyModule.jsx"), /frame\.family\.codes\.includes\(Number\(project\?\.epsg\)\)/);
  for (const l of ["es", "pt", "fr", "ar"]) assert.ok(JSON.parse(read(`src/locales/${l}.json`))["{file}: {col} says {name}."], l);
});
