// TASKS.csv #3112 (split from #2917, WA iron) — 'Add unit volumes' built the unit under a run's last top as a body although nothing models
// its base (it runs to the model box's floor). It is left out unless the user asks, and when built it is named for what it is.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { isOpenUnit, openUnitText } from "../src/lib/viewer/openUnitVolume.js";
import * as THREE from "three";
import { addUnitVolumes } from "../src/modules/viewer/importSolid.js";

test("the open unit is the run's lowest unit as #2917 records it", () => {
  const ob = { unit: "TNAM", top: "Top of TNAM", floorRL: 340 };
  assert.equal(isOpenUnit(ob, "TNAM"), true);
  assert.equal(isOpenUnit(ob, "BIF"), false);
  assert.equal(isOpenUnit(null, "TNAM"), false);
  assert.equal(isOpenUnit({ unit: null }, "null"), false);
});

test("its name, tooltip and note say 'below Top of X, to the box floor at RL n' (no RL in a trend's warped frame)", () => {
  const t = openUnitText({ unit: "TNAM", top: "Top of TNAM", floorRL: 340 }, "TNAM", "stack Top of TNAM", "13 Nov 14:02");
  assert.equal(t.where, "below Top of TNAM, to the box floor at RL 340");
  assert.equal(t.name, "TNAM volume, below Top of TNAM, to the box floor at RL 340 (Top of TNAM, 13 Nov 14:02)");
  assert.match(t.tip, /^TNAM: no base modelled — this solid is everything below Top of TNAM, to the box floor at RL 340, not the unit's own body$/);
  assert.equal(openUnitText({ unit: "X", top: "Top of X", floorRL: null }, "X", "m", "w").where, "below Top of X, to the box floor");
});

test("wiring: addUnitVolumes asks before building the open unit, names it, and says when it was left out", () => {
  const v = fs.readFileSync(new URL("../src/modules/viewer/importSolid.js", import.meta.url), "utf8");
  const f = v.slice(v.indexOf("export async function addUnitVolumes(c) {"));
  assert.match(f, /const ob = lb\.openBelow, openLabel = lb\.block\.labels\.find\(\(l\) => l != null && isOpenUnit\(ob, l\)\)/);
  assert.match(f, /const \{ isOpenUnit, openUnitText \} = await import\("\.\.\/\.\.\/lib\/viewer\/openUnitVolume\.js"\);/, "loaded on use, not at startup");
  assert.match(f, /const withOpen = openLabel != null && await askConfirm\(tr\("\{unit\} has no modelled base: /);
  assert.match(f, /if \(ot && !withOpen\) return;/);
  assert.match(f, /name: ot \? ot\.name : /);
  assert.match(f, /notice\("\{unit\} was left out: no base is modelled/);
  assert.match(f, /if \(openLabel == null \|\| withOpen\) setNotices/, "no 'no modelled unit cells' notice when the open unit was the only one and left out");
});

// the handler itself (moved to viewer/importSolid.js, loaded on use): a closed unit volume in the scene, the list and the notice
test("addUnitVolumes builds the volume of a modelled unit and says so", async () => {
  const [nx, ny, nz] = [4, 4, 4], ids = new Int32Array(nx * ny * nz);
  for (let i = 0; i < ids.length; i++) ids[i] = i % nz < 2 ? 1 : 0;
  const lb = { block: { extent: [0, 40, 0, 40, 0, 40], resolution: [nx, ny, nz], ids, labels: ["A"] }, units: [{ name: "A", color: "#888888" }], origin: { x: 0, y: 0, z: 0 }, title: "syn", when: "now" };
  const st = { surfaces: [], notices: [] }, group = new THREE.Group();
  await addUnitVolumes({
    lastLithBlock: lb, unitCellCount: () => 32, BIG_UNIT_BLOCKS: 300000, originRef: { current: { x: 0, y: 0, z: 0 } }, implicitSurfaces: [], removeImplicitSurface: () => {},
    setNotices: (f) => { st.notices = f(st.notices); }, lithUnitColor: () => "#888888", implicitGroupRef: { current: group }, implicitMeshesRef: { current: {} },
    setImplicitSurfaces: (f) => { st.surfaces = f(st.surfaces); },
  });
  assert.equal(st.surfaces.length, 1);
  assert.equal(st.surfaces[0].type, "unit_volume");
  assert.equal(st.surfaces[0].params.unit, "A");
  assert.equal(group.children.length, 1);
  assert.equal(st.notices.length, 1);
});
