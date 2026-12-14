// TASKS.csv #4692 (audit GS-65) — the .geoh5 / KMZ exports read the terrain's filled nodes (demFill.js: the mean
// elevation) as ground: a sample with no elevation took the fill, and the fill was drawn in the terrain mesh.
// Synthetic grid only.
import test from "node:test";
import assert from "node:assert/strict";
import { projectGeoh5Elements } from "../src/lib/geoh5Export.js";
import { terrainMesh } from "../src/lib/kmzModels.js";
import { fillNoData } from "../src/lib/demFill.js";

// 3 x 3 nodes over [0, 0, 2, 2], row 0 north; the centre node (x 1, y 1) has no data
const terrain = () => {
  const f = fillNoData([100, 110, 120, 130, NaN, 150, 160, 170, 180]);
  return { name: "t", bbox: [0, 0, 2, 2], gridW: 3, gridH: 3, elevations: f.elevations, noDataMask: f.noDataMask };
};
const nodes = (m) => Array.from({ length: m.xyz.length / 3 }, (_, i) => [m.xyz[3 * i], m.xyz[3 * i + 1]]);

test("#4692 a sample over the gap gets no elevation; a measured one and a corner keep theirs", () => {
  const store = { terrain: terrain(), surfaceSamples: [
    { sample_id: "gap", x: 1, y: 1, z: null },
    { sample_id: "measured", x: 1, y: 1, z: 777 },
    { sample_id: "corner", x: 0, y: 2, z: null },
  ] };
  const { elements, left } = projectGeoh5Elements(store);
  const pts = elements.find((e) => e.name === "Surface samples");
  assert.deepEqual(pts.data[0].values, ["measured", "corner"]);
  assert.deepEqual(pts.vertices, [1, 1, 777, 0, 2, 100]);
  assert.ok(left.some((s) => /1 surface sample/.test(s)), left.join(" | "));
});

test("#4692 the filled node is in no terrain face, in geoh5 and in the KMZ's mesh", () => {
  const m = terrainMesh(terrain());
  assert.equal(nodes(m).length, 8);
  assert.ok(!nodes(m).some(([x, y]) => x === 1 && y === 1));
  const el = projectGeoh5Elements({ terrain: terrain() }).elements.find((e) => e.kind === "surface");
  assert.equal(el.vertices.length, 24);
});

test("#4692 thinning the grid does not bridge a gap", () => {
  const W = 9, values = Array.from({ length: W * W }, (_, i) => 100 + (i % W));
  values[2 * W + 2] = NaN; // inside the north-west coarse square when thinned to 3 x 3 nodes
  const f = fillNoData(values);
  const m = terrainMesh({ bbox: [0, 0, 8, 8], gridW: W, gridH: W, elevations: f.elevations, noDataMask: f.noDataMask }, 3);
  assert.ok(m.thinnedBy > 2);
  const inGapSquare = (tri) => tri.every(([x, y]) => x <= m.thinnedBy && y >= 8 - m.thinnedBy);
  const at = nodes(m), tris = [];
  for (let k = 0; k < m.indices.length; k += 3) tris.push([0, 1, 2].map((j) => at[m.indices[k + j]]));
  assert.equal(tris.filter(inGapSquare).length, 0);
  assert.ok(tris.length > 0);
});

test("#4692 a line layer that loses a line in the gap is named among what was left out", () => {
  const store = { terrain: terrain(), boundaries: [{ name: "Claims", polylines: [[[0, 2], [0.4, 2]], [[1, 1], [1.2, 1]]] }] };
  const { elements, left } = projectGeoh5Elements(store);
  assert.equal(elements.find((e) => e.name === "Claims").cells.length, 2);
  assert.ok(left.some((s) => s.includes("Claims")), left.join(" | "));
});
