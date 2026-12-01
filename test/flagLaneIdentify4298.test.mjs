// TASKS.csv #4298 (the remainders of #4196): the Layout sheet's legend lists the custom layers' bar lanes, and a click or a hover on a bar lane names its layer, field and
// depth. A bar is placed in the vertex shader, so a ray cannot find it: barPick.js repeats the placement in pixels. Made-up data.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { traceBarsMesh, BAR_PX, BAR_GAP_PX } from "../src/lib/viewer/traceBars.js";
import { pickBar, barItemAt, barTip } from "../src/lib/viewer/barPick.js";
import { customBars, barLanes, customBarLegendGroups, fieldRows } from "../src/lib/customBars.js";

const swir = { id: "custom_7", name: "SWIR flags", unit: "", rows: [
  { hole_id: "DH-1", depth: 20, value: 1, chlorite: 0 }, { hole_id: "DH-1", depth: 30, value: 1, chlorite: 1 }, { hole_id: "DH-1", depth: 40, value: 0, chlorite: 1 }] };
const styles = { "custom:custom_7": { barFields: ["value", "chlorite"] } };

// a vertical hole down the y axis from the origin, seen from the side by a camera 200 m off
const look = { at: (md) => ({ x: 0, y: -md, z: 0 }) };
const W = 800, H = 600;
function scene() {
  const lanes = barLanes([swir], {}, styles), { bars, scale } = customBars(lanes);
  const mesh = traceBarsMesh(bars, () => look, () => "#336699");
  mesh.name = "custom_bars"; mesh.userData.barLanes = scale;
  const group = new THREE.Group(); group.add(mesh);
  const camera = new THREE.PerspectiveCamera(40, W / H, 1, 1000);
  camera.position.set(0, -30, 200); camera.lookAt(0, -30, 0); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  const px = (y) => { const v = new THREE.Vector3(0, y, 0).project(camera); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
  return { mesh, group, camera, px, scale };
}

test("a point layer's flag lane: a click on a bar finds it, beside the trace and at its depth only", () => {
  const { mesh, camera, px } = scene();
  const [tx, ty] = px(-30); // the trace at 30 m
  const lane0 = tx - (BAR_GAP_PX + 8), lane1 = tx - (BAR_GAP_PX + (BAR_PX + BAR_GAP_PX) + 8); // a vertical hole seen from the side: the bars stand out to the left
  const a = pickBar(mesh.userData.barPick, camera, W, H, lane0, ty);
  assert.ok(a, "the first lane at 30 m");
  assert.equal(mesh.userData.barPick.bars[a.i].lane, 0);
  const b = pickBar(mesh.userData.barPick, camera, W, H, lane1, ty);
  assert.equal(mesh.userData.barPick.bars[b.i].lane, 1, "the second lane is further out");
  assert.equal(pickBar(mesh.userData.barPick, camera, W, H, tx + 20, ty), null, "the other side of the trace: nothing");
  assert.equal(pickBar(mesh.userData.barPick, camera, W, H, lane0, px(-60)[1]), null, "below the last sample: nothing");
  assert.equal(pickBar(mesh.userData.barPick, camera, W, H, tx - BAR_GAP_PX - 2 * (BAR_PX + BAR_GAP_PX) - 20, ty), null, "past the last lane: nothing");
});

test("the Identify item names the layer, the field and the depth (a 0 draws nothing, so is never found)", () => {
  const { group, camera, px } = scene();
  const rect = { left: 0, top: 0, width: W, height: H }, [tx, ty] = px(-30);
  const origin = { x: 500000, y: 5500000, z: 300 };
  const chl = barItemAt(group, camera, rect, tx - (BAR_GAP_PX + (BAR_PX + BAR_GAP_PX) + 8), ty, origin);
  assert.equal(chl.layer, "SWIR flags");
  assert.equal(chl.title, "DH-1");
  assert.deepEqual(chl.fields.map(([k, v]) => [k, v]), [["chlorite", "1"], ["Depth", "30 m"]]);
  assert.ok(Math.abs(chl.point.y + 30) < 3, "the point on the trace is at 30 m");
  assert.equal(chl.world.z, chl.point.y + 300);
  assert.match(barTip(chl), /^SWIR flags: DH-1\nchlorite 1, Depth 30 m$/);
  const val = barItemAt(group, camera, rect, tx - (BAR_GAP_PX + 8), ty, origin);
  assert.equal(val.fields[0][0], "Value", "the layer's own value lane is 'Value'");
  const [, ty20] = px(-20);
  assert.equal(barItemAt(group, camera, rect, tx - (BAR_GAP_PX + (BAR_PX + BAR_GAP_PX) + 8), ty20, origin), null, "chlorite is 0 at 20 m: no bar there");
  group.visible = false;
  assert.equal(barItemAt(group, camera, rect, tx - 14, ty, origin), null, "a hidden group answers nothing");
});

test("an interval row says its span; a depth-only row keeps the depth it stands for", () => {
  const rows = fieldRows(swir, "value", true);
  assert.deepEqual(rows.map((r) => r.at), [20, 30, 40], "the point rows keep their depth");
  assert.equal(fieldRows({ id: "i", rows: [{ hole_id: "H", from: 0, to: 5, value: 1 }] }, "value", false)[0].at, undefined);
});

test("the Layout legend lists the custom bar lanes after the minerals' own, as the 3D view does", () => {
  const g = customBarLegendGroups([swir], {}, styles, 0)[0];
  assert.equal(g.key, "custom_bars");
  assert.deepEqual(g.items.map((i) => [i[0], i[2].value]), [["SWIR flags", "▮ = present"], ["chlorite", "▮ = present"]]);
  const after = customBarLegendGroups([swir], {}, styles, 2)[0];
  assert.notEqual(after.items[0][1], g.items[0][1], "the lanes' colours follow the lanes the minerals took");
  assert.deepEqual(customBarLegendGroups([swir], { custom_7: false }, styles, 0), [], "a hidden layer lists nothing");
  assert.deepEqual(customBarLegendGroups([swir], {}, {}, 0), [], "no lane chosen: nothing");
});

test("wiring: Layout builds the group, Identify and the hover tooltip ask barPick", () => {
  const layout = fs.readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  assert.match(layout, /customBarLegendGroups\(customLayers/);
  const idf = fs.readFileSync(new URL("../src/lib/viewer/identify.js", import.meta.url), "utf8");
  assert.match(idf, /barItemAt\(r\.sceneRef/);
  const vm = fs.readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.match(vm, /bp\.barItemAt\(traceBarsRef\.current/);
  assert.match(fs.readFileSync(new URL("../src/lib/viewer/traceBars.js", import.meta.url), "utf8"), /userData\.barPick/);
});
