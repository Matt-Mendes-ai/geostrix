// TASKS.csv #4209 (Kendal review) — the Trend helper said 'These two agree' between the plane of a unit's 5 logged contacts and the surface modelled from those same
// contacts, pre-selected that plane, listed two builds of one surface as two cards, called the cover's bases 'tops', and 'Pick a surface' called any modelled surface
// 'Strength: strong' (a closed halo, a fault built from a typed dip). Synthetic data.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trendCandidates, surfaceTrend } from "../src/lib/trendCandidates.js";
import { gatherTrendData } from "../src/lib/trendHelperData.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// a plane dipping 8° towards 038°, sampled at 5 contacts and as a surface mesh
const dip = 8 * Math.PI / 180, az = 38 * Math.PI / 180, nx = Math.sin(az), ny = Math.cos(az);
const zAt = (x, y) => 500 - Math.tan(dip) * (x * nx + y * ny);
const contacts = [[0, 0], [400, 50], [900, 300], [905, 302], [300, 600]].map(([x, y]) => ({ x, y, z: zAt(x, y) }));
const mesh = []; for (let x = 0; x <= 900; x += 60) for (let y = 0; y <= 600; y += 60) mesh.push({ x, y, z: zAt(x, y) });

test("#4209 a surface built from a unit is no second witness of that unit's contacts; repeated builds are one card; a few contacts are not pre-selected", () => {
  const r = trendCandidates({ units: [{ code: "UNS", pts: contacts, base: true }], surfaces: [
    { id: "s1", name: "Base of UNS", from: "UNS", pts: mesh }, { id: "s2", name: "Base of UNS", from: "UNS", pts: mesh }] });
  const c = r.candidates.find((x) => x.source === "contacts"), m = r.candidates.filter((x) => x.source === "model");
  assert.equal(m.length, 1, "one card for two builds of one surface");
  assert.equal(m[0].id, "model:s2", "the newest build");
  assert.deepEqual([c.agreesWith, m[0].agreesWith], [[], []]);
  assert.equal(c.agreeText, undefined);
  assert.equal(c.reason, "The best-fit plane of 5 logged bases of UNS.");
  assert.equal(r.suggestedId, null, "nothing pre-selected from 5 contacts or a model of them");
  assert.equal(r.none, true);
  // a surface from ANOTHER unit still agrees, and 8 contacts can be suggested
  const eight = [...contacts, ...[[100, 400], [600, 100], [700, 550]].map(([x, y]) => ({ x, y, z: zAt(x, y) }))];
  const r2 = trendCandidates({ units: [{ code: "UNS", pts: eight }], surfaces: [{ id: "s3", name: "Top of OTHER", from: "OTHER", pts: mesh }] });
  const c2 = r2.candidates.find((x) => x.source === "contacts");
  assert.deepEqual(c2.agreesWith, ["model:s3"]);
  assert.equal(c2.reason, "The best-fit plane of 8 logged tops of UNS.");
  assert.ok(r2.suggestedId);
});

test("#4209 a closed shell says so; Pick a surface is at most fair, a model, and a closed shell said", () => {
  const r = trendCandidates({ surfaces: [{ id: "h", name: "Alteration halo: CHL", closed: true, pts: mesh }] });
  assert.ok(r.candidates[0].warnings.includes("A closed shell: this is its flattening plane, not a contact."));
  const s = surfaceTrend("Fault: Fault 1", mesh);
  assert.equal(s.strength, "fair");
  assert.deepEqual(s.warnings, ["From a model, not a measurement."]);
  assert.deepEqual(surfaceTrend("Alteration halo: CHL", mesh, { closed: true }).warnings, ["From a model, not a measurement.", "A closed shell: this is its flattening plane, not a contact."]);
});

test("#4209 the helper's data carries the surface's unit, whether it is closed, and a cover unit's bases", () => {
  const d = gatherTrendData({ surfaces: [{ id: "a", name: "Base of UNS", from: "UNS", closed: false }], surfacePoints: () => mesh, units: ["UNS"], unitTopPoints: () => contacts, unitIsBase: (c) => c === "UNS" });
  assert.deepEqual([d.surfaces[0].from, d.surfaces[0].closed, d.units[0].base], ["UNS", false, true]);
  const p = read("../src/modules/viewer/panes/SettingsPane.jsx");
  assert.ok(p.includes("surfaces={implicitSurfaces.map((x) => ({ id: x.id, name: x.name, from: x.params?.surface ?? null, closed: /shell|envelope|halo|solid|unit_body/i.test("));
  assert.ok(p.includes(".filter(Boolean)} unitIsBase={(code) => !!topsOfUnit(code)?.base} /* #4209 */"), "after unitTopPoints, the TrendHelper's only (the #2428 pin reads units= then unitTopPoints=)");
  assert.equal(p.split("unitIsBase=").length, 2);
  assert.ok(read("../src/modules/viewer/TrendHelper.jsx").includes("surfaceTrend(s.name, sources.surfacePoints?.(s.id) || [], { closed: !!s.closed } /* #4209 */)"));
});
