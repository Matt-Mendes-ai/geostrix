// TASKS.csv #4691 (audit GS-64) — a bearing read on a mine grid (or a local grid's file in another CRS) was turned by the tie's rotation only.
// Positions go through the tie AND, when the tie's CRS is not the project's (or the file's), through a reprojection between the two zones;
// the bearing missed that second step (4.92° between UTM 10 and 11 at the audit's common point). Checked against the transformed short
// segment (1 m along the bearing, both ends through the position transform), both directions, matching and differing zones.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tieFromOrigin, fileToLocal, fileBearingToLocal } from "../src/lib/localGridTie.js";
import { mineToProject, collarsOnMineGrid, mineBearingToProject } from "../src/lib/mineGrid.js";
import { bearingTurn } from "../src/lib/reproject.js";

const RAD = Math.PI / 180;
const bearingOf = (T, p, q) => { const [x0, y0] = T(...p), [x1, y1] = T(...q); return ((Math.atan2(x1 - x0, y1 - y0) / RAD) % 360 + 360) % 360; };
const step = ([x, y], a, d = 1) => [x + d * Math.sin(a * RAD), y + d * Math.cos(a * RAD)];
const tieAt = (rotationDeg) => tieFromOrigin({ lx: 0, ly: 0, wx: 500000, wy: 6100000, rotationDeg, scale: 1, epsg: 32610 });
const projectOn = (epsg, rotationDeg) => ({ name: "Test", crsSet: true, epsg, mineGrid: { name: "Mine grid", tie: tieAt(rotationDeg) } });

test("#4691 mine grid -> project: the tie's rotation plus the convergence between the zones, as the transformed segment says", () => {
  let worst = 0;
  for (const rot of [0, 15, -32.5]) for (const [lx, ly] of [[0, 0], [1500, -800], [-4000, 2500]]) for (const a of [0, 45, 90, 200, 315]) {
    const mg = { name: "Mine grid", tie: tieAt(rot) }, T = mineToProject(mg, 32611);
    const ref = bearingOf(T, [lx, ly], step([lx, ly], a));
    worst = Math.max(worst, Math.abs(bearingTurn(ref, mineBearingToProject(mg, 32611, lx, ly, a))));
  }
  assert.ok(worst < 1e-4, `worst ${worst}°`);
  const mg = { name: "Mine grid", tie: tieAt(15) };
  assert.ok(Math.abs(mineBearingToProject(mg, 32611, 0, 0, 90) - 79.923662) < 1e-5, "the audit's 15° case (was 75°)");
  assert.equal(mineBearingToProject(mg, 32610, 0, 0, 90), 75, "same zone: the rotation alone, exactly as before");
  assert.equal(mineBearingToProject(mg, 32611, 0, 0, NaN), NaN);
});

test("#4691 collars read on the mine grid: the azimuth turns by the rotation and the convergence (the audit's 90° heading)", () => {
  for (const [rot, want] of [[0, 94.923661], [15, 79.923662]]) {
    const rows = [{ hole_id: "DH-23-001", x: 0, y: 0, azimuth: 90 }];
    const r = collarsOnMineGrid(rows, projectOn(32611, rot));
    assert.equal(r.moved, 1);
    assert.ok(Math.abs(rows[0].azimuth - want) < 1e-5, `rot ${rot}: ${rows[0].azimuth} (was ${90 - rot})`);
    assert.equal(r.turned, 1);
  }
  const same = [{ hole_id: "DH-23-001", x: 0, y: 0, azimuth: 90 }];
  collarsOnMineGrid(same, projectOn(32610, 15));
  assert.equal(same[0].azimuth, 75, "same zone: unchanged behaviour");
  const zero = [{ hole_id: "DH-23-001", x: 0, y: 0, azimuth: 90 }];
  assert.equal(collarsOnMineGrid(zero, projectOn(32610, 0)).turned, 0, "no rotation, no zone change: nothing turned");
  const trueNorth = [{ hole_id: "DH-23-001", x: 0, y: 0, azimuth: 90 }];
  collarsOnMineGrid(trueNorth, projectOn(32611, 15), { gridAzimuths: false });
  assert.equal(trueNorth[0].azimuth, 90, "a true / magnetic azimuth is not turned here (converted elsewhere, never twice)");
});

test("#4691 a file in another zone -> the local grid: the convergence to the tie's CRS plus the rotation (was the rotation alone)", () => {
  const tie = tieAt(15);
  let worst = 0;
  for (const [x, y] of [[116877, 6116467], [118400, 6113900]]) for (const a of [0, 45, 90, 200, 315]) { // UTM 11 coordinates near the tie point
    const L = (px, py) => { const l = fileToLocal(tie, px, py, 32611); return [l.x, l.y]; };
    const ref = bearingOf(L, [x, y], step([x, y], a));
    worst = Math.max(worst, Math.abs(bearingTurn(ref, fileBearingToLocal(tie, x, y, 32611, a))));
  }
  assert.ok(worst < 1e-4, `worst ${worst}°`);
  assert.equal(fileBearingToLocal(tie, 500000, 6100000, 32610, 90), 105, "a file in the tie's own CRS: the rotation alone, exactly as before");
  assert.equal(fileBearingToLocal(tie, 0, 0, 32611, null), null);
});

test("#4691 wired: the import's collars, survey azimuths and file-to-local azimuths, and Surface Geology's dip directions / strikes", () => {
  const imp = readFileSync(new URL("../src/modules/viewer/importPipelineImpl.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(imp, /r\.azimuth = fileBearingToLocal\(gridTie, x0, y0, fromEpsg, r\.azimuth\)/);
  assert.match(imp, /mineBearingToProject\(mg, projEpsg, lx, ly, r\.azimuth\)/);
  assert.ok(!/bearingToLocal\(gridTie, r\.azimuth\)/.test(imp));
  const sm = readFileSync(new URL("../src/components/SurfaceMappingPanel.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(sm, /fileBearingToLocal\(gridTie, x0, y0, src, r\.dipDir\)/);
  assert.match(sm, /mineBearingToProject\(ms\.mg, dst, x0, y0, d\)/);
});
