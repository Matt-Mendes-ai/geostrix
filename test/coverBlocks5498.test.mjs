// TASKS.csv #5498 — 'Cover and weathering', then 'Build the blocks': the base of a laterite started as the TOP of a unit, so the rock under it became 'Base of LAT' and
// the laterite was left out. Synthetic geometry only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { surfaceStart, surfacesToBlock } from "../src/lib/surfaceSolids.js";
import { SOLID_SURFACE_TYPES } from "../src/lib/viewer/modelHelpers.js";
import { notModelledText, notModelledShort } from "../src/lib/aboveTops.js";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const start = (s, o = {}) => surfaceStart(s, { solidTypes: SOLID_SURFACE_TYPES, ...o });
const role = (s, o) => start(s, o).role;
// a surface z = f(x, y) over 690 x 580 m
const mesh = (f, n = 50) => {
  const p = [], ix = [], id = (i, j) => i * (n + 1) + j;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) p.push((690 * i) / n, (580 * j) / n, f((690 * i) / n, (580 * j) / n));
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) ix.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i, j + 1));
  return { positions: new Float64Array(p), indices: new Uint32Array(ix) };
};
const thick = (x, y) => 13.5 + 11.5 * Math.sin(x / 90 + 1) * Math.sin(y / 70); // 2 to 25 m
const ground = (x, y) => 200 + 25 * Math.sin(x / 160) * Math.cos(y / 190);
const mm3 = (r, u) => ((r.counts[u] || 0) * r.cellVolume) / 1e6;
const truth = (() => { let v = 0; for (let x = 1; x < 690; x += 2) for (let y = 1; y < 580; y += 2) v += 4 * thick(x, y); return v / 1e6; })();
const box = [0, 690, 0, 580, 140, 235];

test("the base of a cover starts as its unit's base, and the unit is X, not 'Base of X'", () => {
  const s = start({ id: "a", type: "overburden_base", name: "Base of LAT" });
  assert.deepEqual([s.role, s.unit, s.cover], ["base", "LAT", true]);
  assert.equal(role({ id: "a", type: "overburden_base", name: "Base of LAT", visible: false }), "none");
  const d = start({ id: "e", type: "explicit_surface", name: "Base of LAT" }, { defs: [{ surfaceId: "e", name: "Base of LAT", unit: "LAT", contact: "lower", shape: "ground" }] }); // the tool's other route (#4307)
  assert.deepEqual([d.role, d.unit, d.cover], ["base", "LAT", true]);
});

test("the cover's blocks are the cover: its volume within 2 %, and the rock under it is no unit", () => {
  const cov = { name: "Base of LAT", unit: "LAT", role: "base", ...mesh((x, y) => ground(x, y) - thick(x, y)) };
  const r = surfacesToBlock({ tops: [cov], extent: box, cell: 5, ground, coverUnit: "LAT" });
  assert.deepEqual(Object.keys(r.counts).filter((k) => r.counts[k]), ["LAT"]);
  assert.ok(Math.abs(mm3(r, "LAT") / truth - 1) < 0.02, `${mm3(r, "LAT")} for ${truth}`);
  const old = surfacesToBlock({ tops: [{ ...cov, unit: "Base of LAT", role: "top" }], extent: box, cell: 5, ground });
  assert.ok(mm3(old, "Base of LAT") > 2 * truth, "the fault: the rock below counted as the unit");
});

test("a cover over a stack: also where the unit below was fitted a little above the cover's base", () => {
  const b = (x, y) => ground(x, y) - thick(x, y);
  const tops = [{ name: "Base of LAT", unit: "LAT", role: "base", ...mesh((x, y) => b(x, y) - 6) }, { name: "Top of SAP", unit: "SAP", role: "top", ...mesh(b) }, { name: "Top of BRK", unit: "BRK", role: "top", ...mesh((x, y) => b(x, y) - 30) }];
  for (const order of [tops, [tops[1], tops[0], tops[2]]]) {
    const r = surfacesToBlock({ tops: order, extent: box, cell: 5, ground, coverUnit: "LAT" });
    assert.ok(Math.abs(mm3(r, "LAT") / truth - 1) < 0.03, `LAT ${mm3(r, "LAT")} for ${truth}`);
    assert.ok(Math.abs(mm3(r, "SAP") / ((690 * 580 * 30) / 1e6) - 1) < 0.03, `SAP ${mm3(r, "SAP")}`);
    assert.ok(r.counts.BRK > 0);
  }
});

test("where the ground is unknown the cover is not filled up to the box, and without a cover nothing changes", () => {
  const cov = { name: "Base of LAT", unit: "LAT", role: "base", ...mesh(() => 180) };
  const half = surfacesToBlock({ tops: [cov], extent: box, cell: 5, ground: (x) => (x < 345 ? 200 : NaN), coverUnit: "LAT" });
  assert.ok(Math.abs(mm3(half, "LAT") - (345 * 580 * 20) / 1e6) < 0.06);
  const plain = surfacesToBlock({ tops: [cov], extent: box, cell: 5 }), withUnit = surfacesToBlock({ tops: [cov], extent: box, cell: 5, coverUnit: "LAT" });
  assert.deepEqual(withUnit.counts, plain.counts);
});

test("the role each type of open surface starts with", () => {
  for (const type of ["fault", "dyke", "breccia_body", "vein_hangingwall", "vein_footwall", "vein_solid", "mineralization_envelope", "alteration_envelope", "geophysical_shell", "unit_body", "intrusion_body",
    "pit_shell", "pit_design", "stope", "dump", "development", "design_solid", "clipped_solid", "boolean_solid", "merged_ground", "explicit_surface_kept", "imported"]) assert.equal(role({ id: "a", type, name: "A" }), "none", type);
  for (const type of ["stratigraphic_contact", "unconformity", "intrusive_contact", "explicit_surface", "other"]) assert.equal(role({ id: "a", type, name: "Top of A" }), "top", type);
  assert.equal(start({ id: "a", type: "stratigraphic_contact", name: "Top of A" }).unit, "A");
  assert.deepEqual([role({ id: "a", type: "other", name: "Base of A" }), start({ id: "a", type: "other", name: "Base of A" }).unit], ["base", "A"]);
  // an imported open surface keeps no role (#804), but set by hand it bounds A
  assert.equal(start({ id: "a", type: "imported", name: "Base of A" }).unit, "A");
  assert.equal(role({ id: "a", type: "imported", name: "A" }, { closed: true }), "solid");
});

test("a closed design starts as Not used, also a trimmed copy of one; a closed body of rock or grade is still a solid", () => {
  for (const type of ["pit_shell", "pit_design", "stope", "dump", "development", "design_solid"]) {
    assert.equal(role({ id: "a", type, name: "A" }, { closed: true }), "none", type);
    assert.equal(role({ id: "t", type: "trimmed_surface", name: "A2", params: { sourceId: "a" } }, { closed: true, surfaces: [{ id: "a", type, name: "A" }] }), "none", type);
  }
  for (const type of ["breccia_body", "intrusion_body", "unit_body", "vein_solid", "mineralization_envelope", "alteration_envelope", "clipped_solid", "boolean_solid", "explicit_wireframe"]) assert.equal(role({ id: "a", type, name: "A" }, { closed: true }), "solid", type);
});

test("a trimmed copy is what it was trimmed from, also when that was deleted", () => {
  const cut = (source, extra = {}) => ({ id: "t", type: "trimmed_surface", name: `${source.name} within 50 m · holes`, params: { sourceId: source.id, source: source.name, ...extra } });
  const fault = { id: "f", type: "fault", name: "Fault 1" }, cov = { id: "c", type: "overburden_base", name: "Base of LAT" }, top = { id: "s", type: "stratigraphic_contact", name: "Top of SAP" }, surfaces = [fault, cov, top];
  assert.equal(role(cut(fault), { surfaces }), "none");
  assert.deepEqual([role(cut(cov), { surfaces }), start(cut(cov), { surfaces }).unit], ["base", "LAT"]);
  assert.deepEqual([role(cut(top), { surfaces }), start(cut(top), { surfaces }).unit], ["top", "SAP"]);
  assert.equal(role(cut(fault, { sourceType: "fault" })), "none");
  assert.deepEqual([role(cut(cov)), start(cut(cov)).unit], ["base", "LAT"]); // a copy made before the type was recorded
  assert.equal(role(cut({ id: "v", type: "unit_volume", name: "SAP" }), { surfaces: [{ id: "v", type: "unit_volume", name: "SAP" }], closed: true }), "solid");
  const loop = { id: "t", type: "trimmed_surface", name: "A", params: { sourceId: "t" } };
  assert.equal(role(loop, { surfaces: [loop] }), "top"); // no endless walk
});

test("the rock in no unit is named for what it is: under a cover, below its base", () => {
  const units = [{ name: "LAT" }];
  assert.equal(notModelledText({ units, belowBase: "LAT" }), "below the base of LAT (not modelled)");
  assert.equal(notModelledShort({ units, belowBase: "LAT" }), "below base");
  assert.equal(notModelledText({ units }), "above the top of LAT (not modelled)");
  assert.equal(notModelledText({ units, someBases: true }), "not modelled");
  assert.equal(notModelledShort({ units }), "above tops");
});

test("wiring: the panel, the section key, the cover tool's own run", () => {
  const p = src("components/SurfaceSolidsPanel.jsx");
  assert.match(p, /surfaceStart\(s, \{ surfaces, defs: explicitDefs, closed, solidTypes: SOLID_SURFACE_TYPES \}\)/);
  assert.match(p, /\.\.\.\(coverUnit \? \{ belowBase: coverUnit \}/);
  assert.match(src("modules/viewer/modellingRuns.js"), /\.\.\.\(baseRun \? \{ belowBase: topSpec\.meshName \} : \{\}\)/);
  assert.match(src("modules/viewer/sectionPayload.js"), /const none = notModelledText\(lb\);/);
  assert.match(src("components/SolidToolsModal.jsx"), /sourceType: solid\.type/);
});
