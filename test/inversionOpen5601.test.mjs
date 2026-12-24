// TASKS.csv #5601 — an inverted model opens with its anomalous part (not as a closed box), one property of a DC / IP run at a time
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openAnomaly } from "../src/lib/inversionOpen.js";
import { isTargetModel } from "../src/lib/targetModel.js";
import { voxelLegendGroups } from "../src/lib/legendGroups.js";
import { voxel3dModels } from "../src/lib/dcip3d.js";

// 900 background cells near zero and a body of 100
const values = (sign) => Array.from({ length: 1000 }, (_, i) => (i < 900 ? (i % 10) * 1e-4 : sign * (0.008 + (i - 900) * 1e-4)));

test("#5601 a positive body opens from 30 % of the 99.5th percentile; a negative one from the low side", () => {
  const up = openAnomaly(values(1));
  assert.ok(up.threshold > 0.004 && up.threshold < 0.0065, String(up.threshold));
  assert.equal(up.shownFrom, up.threshold);
  const down = openAnomaly(values(-1));
  assert.ok(down.rangeMax < -0.004, String(down.rangeMax));
  assert.equal(down.shownTo, down.rangeMax);
  assert.equal(down.threshold, undefined);
});

test("#5601 a flat model opens whole", () => {
  assert.deepEqual(openAnomaly(Array(50).fill(0)), {});
  assert.deepEqual(openAnomaly(Array(50).fill(0.02)), {});
});

const model = (extra) => {
  const cells = values(1).map((value, i) => ({ x: i, y: 0, z: 0, dx: 1, dy: 1, dz: 1, value }));
  return { id: "m", name: "susc", cells, min: 0, max: 0.0179, threshold: 0, rangeMax: 0.0179, visible: true, colorMode: "continuous", stops: [{ value: 0, color: "#000000" }, { value: 0.0179, color: "#ffffff" }], ...extra };
};

test("#5601 as opened, the model is not a target range; its legend says where it starts", () => {
  const open = openAnomaly(values(1)), m = model(open);
  assert.equal(isTargetModel(m), false);
  assert.equal(isTargetModel(model({ ...open, threshold: 0.012 })), true); // the user narrowed it
  assert.match(voxelLegendGroups([m])[0].label, /≥ 0\.00/);
  const low = openAnomaly(values(-1)), n = model({ cells: values(-1).map((value) => ({ value })), min: -0.0179, max: 0.0009, threshold: -0.0179, ...low });
  assert.equal(isTargetModel(n), false);
  assert.match(voxelLegendGroups([n])[0].label, /≤ -0\.00/);
});

test("#5601 a 3D DC / IP run shows one property: resistivity; chargeability is listed hidden", () => {
  const cells = { x: [], y: [], z: [], dx: [], dy: [], dz: [], resistivity: [], chargeability: [], support: [] };
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 3; k++) {
    cells.x.push(i * 10 + 5); cells.y.push(j * 10 + 5); cells.z.push(-k * 5 - 2.5); cells.dx.push(10); cells.dy.push(10); cells.dz.push(5);
    cells.resistivity.push(100 + i); cells.chargeability.push(10 + j); cells.support.push(0.5);
  }
  const made = voxel3dModels({ cells, mesh: { core: 10, depth: 15 } }, { cut: 0.02, request: { mesh: { core: 10, depth: 15 }, topo: [], readings: [[0, 0, 0, 40, 0, 0, 0, 40, 0, 40, 40, 0]] },
    kinds: ["observed", "extrapolated"], params: {}, fields: [["resistivity", "dc", "Resistivity (ohm·m)", "r"], ["chargeability", "ip", "Chargeability (ms)", "c"]] });
  const shown = made.filter((m) => m.model.visible !== false);
  assert.deepEqual(shown.map((m) => [m.field, m.kind]), [["resistivity", "extrapolated"]]);
  assert.equal(made.length, 4);
});

test("#5601 the potential-field result uses it, the 2D lines show one property, the 3D pane draws the block", () => {
  const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
  assert.match(read("components/InversionPanel.jsx"), /\.\.\.openAnomaly\(vals\)/);
  assert.match(read("components/DcipPanel.jsx"), /m\.property === all\[0\]\.property \? m : \{ \.\.\.m, visible: false \}/);
  for (const p of ["components/Dcip3dPanel.jsx", "components/Dcip3dArrayPanel.jsx"]) assert.match(read(p), /<BlockPicture \{\.\.\.picture\} \/>/);
});
