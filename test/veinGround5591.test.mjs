// TASKS.csv #5591 — a vein solid is not cut at the ground: how much of it stands above is measured and said.
import test from "node:test";
import assert from "node:assert/strict";
import { buildVeinModel } from "../src/lib/vein.js";
import { veinAboveGround, veinVolumeParts } from "../src/lib/veinExtent.js";
import { modelGround } from "../src/lib/modelGround.js";
import { groundPastEdge } from "../src/lib/cutAtGround.js";
import { veinAbove, veinResult } from "../src/lib/paneSteps.js";
import { provenanceLines } from "../src/lib/meshExport.js";

const flat = (z) => ({ kind: "terrain", name: "t", at: () => z });
// a vertical dyke, 10 m thick, striking north at E 1000, cut every 100 m along strike at the elevations given; collars west of it at RL 500
const dyke = (levels) => [0, 100, 200, 300].flatMap((n) => levels.map((z, k) => ({ holeId: `D${n}-${k}`, from: 100, to: 110, hw: { x: 995, y: 5000 + n, z }, fw: { x: 1005, y: 5000 + n, z } })));
const build = (ints, o = {}) => buildVeinModel(ints, { dip: 90, dipDir: 90, planar: true, searchRadius: 100, ...o });
const collars = [0, 100, 200, 300].flatMap((n) => [0, 1].map((k) => ({ hole_id: `D${n}-${k}`, x: 900 - 60 * k, y: 5000 + n, z: 500, azimuth: 90, dip: 60, length: 300 })));

test("a dyke whose top intercepts are 40 m down: the share above the ground, and how far up", () => {
  const m = build(dyke([460, 360])), a = veinAboveGround(m, flat(500)), total = veinVolumeParts(m).total;
  const top = Math.max(...m.solid.faces.flat().map((i) => m.solid.positions[i].z)); // of the drawn faces
  assert.ok(Math.abs(a.upToM - (top - 500)) < 0.01, `${a.upToM} against ${top - 500}`);
  assert.ok(a.upToM > 40 && a.upToM <= 60.01);
  assert.ok(a.percent > 8 && a.percent < 22, String(a.percent));
  assert.ok(Math.abs(a.m3 - (total * a.percent) / 100) < 1e-6 * total);
});

test("the volume above is the solid's own: all of it, none of it, half of a dipping one", () => {
  const m = build(dyke([460, 360])), total = veinVolumeParts(m).total;
  assert.ok(Math.abs(veinAboveGround(m, flat(-1e4)).m3 - total) < 1e-6 * total);
  assert.equal(veinAboveGround(m, flat(1e4)), null);
  assert.ok(Math.abs(veinAboveGround(m, flat(410)).percent - 50) < 2); // the sheet is centred on RL 410
});

test("a thick flat vein: the part over a ground inside it is measured, not all or nothing", () => {
  const ints = [0, 50, 100].flatMap((x) => [0, 50, 100].map((y) => ({ holeId: `F${x}-${y}`, from: 0, to: 30, hw: { x, y, z: 115 }, fw: { x, y, z: 85 } })));
  const a = veinAboveGround(buildVeinModel(ints), flat(105));
  assert.ok(Math.abs(a.percent - 100 / 3) < 0.5 && Math.abs(a.upToM - 10) < 0.01, JSON.stringify(a)); // a third by thirds of the thickness
});

test("with no terrain, the ground through the collars, also beside them; none under 3 collars", () => {
  const m = build(dyke([460, 360])), g = groundPastEdge(modelGround(null, collars, []).ground);
  assert.equal(g.kind, "collars");
  assert.ok(Math.abs(veinAboveGround(m, g).percent - veinAboveGround(m, flat(500)).percent) < 1e-6); // the dyke is 100 m east of every collar
  assert.equal(veinAboveGround(m, groundPastEdge(modelGround(null, collars.slice(0, 2), []).ground)), null);
});

test("where a terrain has no height nothing is counted", () => {
  const m = build(dyke([460, 360]));
  assert.equal(veinAboveGround(m, { at: () => NaN }), null);
});

test("the pane, the card and the export say it; a solid edited or cut since does not", () => {
  const p = { tool: "vein/dyke (midplane + thickness field)", target: "D", part: "solid", construction: "one midplane", attitudeSource: "user-supplied", dip: 90, dipDir: 90, volumeBetweenHolesM3: 100, volumePastHolesM3: 100, aboveGroundPercent: 12, aboveGroundUpToM: 58, aboveGroundOf: "collars" };
  assert.deepEqual(veinAbove(p), { percent: 12, upToM: 58 });
  assert.deepEqual(veinResult([{ params: p }]).above, { percent: 12, upToM: 58 });
  assert.equal(veinAbove({ ...p, manuallyEdited: true }), null);
  assert.equal(veinAbove(p, 150), null);
  assert.equal(veinAbove({ ...p, aboveGroundPercent: undefined }), null);
  assert.match(provenanceLines("x", p).join("\n"), /Not cut at the ground: about 12 % of the volume as built is above the ground interpolated between the collars, by up to 58 m/);
  assert.match(provenanceLines("x", { ...p, aboveGroundOf: "dem" }).join("\n"), /ground: 12 % of the volume as built is above the terrain \(dem\), by up to 58 m/);
});
