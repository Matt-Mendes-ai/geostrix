// TASKS.csv #5528 — tops that stop at a fault and start again lower: the unit volumes between them (#5524) stay right across the gap, and a reverse
// fault, where one place has two heights, still keeps the block's cells
import test from "node:test";
import assert from "node:assert/strict";
import { slabsFromSurfaces } from "../src/lib/surfaceSlabs.js";
import { slabVolume, volumeUnits } from "../src/lib/unitVolumes.js";

// beds dipping east, 45 m down to the east on a fault dipping 65 degrees; made up
const X = 1000, Y = 700, Z = 400, tan = Math.tan((65 * Math.PI) / 180), THROW = 45;
const bed = (x) => 260 - 0.0875 * (x - 500), depth = [0, 45, 100], faultZ = (x) => 250 - (x - 500) * tan;
const east = (x, z) => z > faultZ(x); // the hanging wall
const model = (sign) => { // sign -1: normal, down to the east; +1: reverse
  const at = (x, z) => { const s = sign * (east(x, z) ? THROW : 0), n = depth.filter((d) => bed(x) + s - d > z).length; return n + 1; };
  const res = [40, 28, 40], ids = []; for (let i = 0; i < res[0]; i++) for (let j = 0; j < res[1]; j++) for (let k = 0; k < res[2]; k++) ids.push(at(((i + 0.5) * X) / res[0], ((k + 0.5) * Z) / res[2]));
  const sheet = (d, side) => { // one side's part of a top, cut at the fault
    const s = side ? sign * THROW : 0, zf = (x) => bed(x) + s - d, meet = (() => { let a = 0, b = X; for (let q = 0; q < 60; q++) { const m = (a + b) / 2; if (zf(m) > faultZ(m)) b = m; else a = m; } return (a + b) / 2; })();
    const [a, b] = side ? [meet, X] : [0, meet], v = [], f = [], n = 20; for (let i = 0; i <= n; i++) for (const y of [0, Y]) { const x = a + ((b - a) * i) / n; v.push([x, y, zf(x)]); } for (let i = 0; i < n; i++) f.push([2 * i, 2 * i + 2, 2 * i + 3], [2 * i, 2 * i + 3, 2 * i + 1]); return { v, f }; };
  const surfaces = depth.map((d, k) => { const p = [sheet(d, false), sheet(d, true)]; return { name: `T${k + 1}`, vertices: [...p[0].v, ...p[1].v], faces: [...p[0].f, ...p[1].f.map((t) => t.map((q) => q + p[0].v.length))] }; });
  const true_ = [0, 0, 0]; for (let x = 0.5; x < X; x++) for (let z = 0.25; z < Z; z += 0.5) { const u = at(x, z) - 2; if (u >= 0) true_[u] += Y / 2; }
  return { block: { extent: [0, X, 0, Y, 0, Z], resolution: res, ids, labels: [null, "T1", "T2", "T3"] }, surfaces, true_ };
};

test("a normal fault: each unit's volume within 1 %, across the gap in its top", () => {
  const m = model(-1), r = slabsFromSurfaces(m); assert.ok(r.slabs, r.why);
  const units = volumeUnits({ block: m.block, slabs: r.slabs }); assert.equal(units.length, 3);
  units.forEach((u, i) => { const v = slabVolume({ block: m.block, slabs: r.slabs }, u); assert.ok(Math.abs(v / m.true_[i] - 1) < 0.01, `${i}: ${v} against ${m.true_[i]}`); });
});

test("a reverse fault: two heights over one place, so not slabs", () => assert.equal(slabsFromSurfaces(model(1)).why, "folded"));
