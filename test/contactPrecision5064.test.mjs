// TASKS.csv #5064 (audit 36, GS-410) — the add-on's contact surface went into a Float32Array in world coordinates before the scene origin
// was taken off: northings 6,500,000.10 and 6,500,000.20 both became 6,500,000, and nearby vertices could coincide. The vertices now stay
// in double precision until addWorldMeshSurface subtracts the origin, as the enclosed-body path already did. Synthetic triangle.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const tri = (x0, y0, z0) => [[x0, y0, z0], [x0 + 0.1, y0, z0], [x0, y0 + 0.1, z0 + 0.1]];
const sceneOf = (A, v, o) => { const p = A.from(v.flat()); const s = []; for (let i = 0; i < p.length; i += 3) s.push([p[i] - o.x, p[i + 2] - o.z, o.y - p[i + 1]]); return s; };
const edges = (s) => [[0, 1], [0, 2], [1, 2]].map(([a, b]) => Math.hypot(s[a][0] - s[b][0], s[a][1] - s[b][1], s[a][2] - s[b][2]));

test("the same small triangle near zero and at UTM coordinates", () => {
  const nearZero = edges(sceneOf(Float64Array, tri(0, 0, 0), { x: 0, y: 0, z: 0 }));
  const utm = { x: 500000, y: 6500000, z: 1000 };
  const f64 = edges(sceneOf(Float64Array, tri(utm.x, utm.y + 0.1, utm.z), utm));
  const f32 = edges(sceneOf(Float32Array, tri(utm.x, utm.y + 0.1, utm.z), utm));
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(f64[i] - nearZero[i]) < 1e-6, `double: ${f64} vs ${nearZero}`);
  assert.ok(f32.some((d, i) => Math.abs(d - nearZero[i]) > 0.01), "the control: single precision in world coordinates loses it");
});

test("the panel keeps the contact's world coordinates in double precision", () => {
  const s = fs.readFileSync(new URL("../src/components/PredictivePanel.jsx", import.meta.url), "utf8");
  assert.match(s, /const pos = new Float64Array\(v\.flat\(\)\)/);
  assert.doesNotMatch(s, /new Float32Array\(v\.flat\(\)\)/);
});
