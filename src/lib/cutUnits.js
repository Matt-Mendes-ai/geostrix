// TASKS.csv #5358 (second part) — every unit (closed solid) cut at the new ground of lib/mergeGround.js, with the volume the excavation
// takes from each. A unit is first taken under the old ground, so what stood above it is not counted as dug. Coordinates are world E, N, Z.
import { clipSolidBySurface, terrainPatchMesh, meanNormalZ, meshBounds } from "./solidBoolean.js";

const belowOf = (surface) => (meanNormalZ(surface.positions, surface.indices) > 0 ? "negative" : "positive");

// the triangles of a mesh whose plan box meets `box`
function near(mesh, box) {
  const P = mesh.positions, I = mesh.indices, out = [];
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    if (Math.max(P[a], P[b], P[c]) < box.x0 || Math.min(P[a], P[b], P[c]) > box.x1 || Math.max(P[a + 1], P[b + 1], P[c + 1]) < box.y0 || Math.min(P[a + 1], P[b + 1], P[c + 1]) > box.y1) continue;
    out.push(I[t], I[t + 1], I[t + 2]);
  }
  const used = new Map(), Q = [];
  const J = out.map((i) => { let id = used.get(i); if (id === undefined) { id = used.size; used.set(i, id); Q.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } return id; });
  return { positions: Float64Array.from(Q), indices: Uint32Array.from(J) };
}

// units: [{ id, positions, indices }]; ground: the merged ground; dug: the excavation's plan box; groundAt, step: the old terrain
// removedM3 is null when one of the two cuts it comes from is open (TASKS.csv #5889)
// -> [{ id, removedM3, positions, indices, volumeM3, closed } | { id, removedM3, empty: true } | { id, failed: reason }], only the units it takes from
export function cutUnits(units, ground, dug, groundAt, step) {
  const out = [];
  for (const unit of units) {
    const box = meshBounds(unit.positions, 2 * step);
    if (box.x1 < dug.x0 || box.x0 > dug.x1 || box.y1 < dug.y0 || box.y0 > dug.y1) continue;
    const old = terrainPatchMesh(groundAt, box, Math.min(512, Math.ceil(Math.max(box.x1 - box.x0, box.y1 - box.y0) / step) + 1));
    const patch = near(ground, box);
    if (!old || !patch.indices.length) continue;
    const before = clipSolidBySurface(unit, old, { keep: belowOf(old) });
    if (!before.ok) { out.push({ id: unit.id, failed: before.reason }); continue; }
    if (before.empty) continue;
    const after = clipSolidBySurface(unit, patch, { keep: belowOf(patch) });
    if (!after.ok) { out.push({ id: unit.id, failed: after.reason }); continue; }
    const taken = before.volumeM3 - (after.empty ? 0 : after.volumeM3), removedM3 = before.closed && (after.empty || after.closed) ? taken : null;
    if (!(taken > Math.max(1, before.volumeM3 * 1e-4))) continue;
    out.push(after.empty ? { id: unit.id, removedM3, empty: true } : { id: unit.id, removedM3, positions: after.positions, indices: after.indices, volumeM3: after.volumeM3, closed: after.closed });
  }
  return out;
}
