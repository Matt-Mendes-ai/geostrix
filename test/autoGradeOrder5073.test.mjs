// TASKS.csv #5073 (Codex audit 37, GS-419) — autoGradeShell thinned large inputs to every k-th row before reading the split, so the row order decided
// what it saw: with low and high grades alternating, every second row was a low grade and the high population vanished. The split and the support
// counts now read every eligible row; the geometry (spacing, grid) is thinned from the rows sorted by hole and depth. Synthetic rows.
import test from "node:test";
import assert from "node:assert/strict";
import { autoGradeShell } from "../src/lib/auto/autoGradeShell.js";

const HOLES = ["DH-23-001", "DH-23-002", "DH-23-003", "DH-23-004"];
const collars = HOLES.map((hole_id, i) => ({ hole_id, x: (i % 2) * 100, y: Math.floor(i / 2) * 100, z: 500 }));
function rows() {
  const n = 40000, depth = new Map(), out = [];
  for (let i = 0; i < n; i++) {
    const h = Math.floor(i / 2) % 4, hole_id = HOLES[h], c = collars[h], d = depth.get(hole_id) || 0;
    depth.set(hole_id, d + 0.1);
    out.push({ hole_id, from: d, to: d + 0.1, value: (i % 2 ? 10 : 1) * (1 + i / n), x: c.x, y: c.y, z: c.z - d - 0.05 });
  }
  return out;
}
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test("alternating, grouped and shuffled orders give the same proposal, with both populations seen", () => {
  const alt = rows();
  const grouped = alt.slice().sort((a, b) => (a.hole_id < b.hole_id ? -1 : a.hole_id > b.hole_id ? 1 : a.value - b.value));
  const shuffled = alt.slice(); for (let i = shuffled.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; }
  const [a, g, s] = [alt, grouped, shuffled].map((r) => autoGradeShell({ collars, samples: r, unit: "ppm" }));
  assert.equal(a.ok, true, JSON.stringify(a.verdict));
  assert.ok(a.values.cutoff > 2 && a.values.cutoff < 10, `the split between the 1-2 and 10-20 groups: ${a.values.cutoff}`);
  assert.ok(Math.abs(a.values.shareAbove - 0.5) < 0.01, `half the length above: ${a.values.shareAbove}`);
  const bare = (v) => ({ ...v, shareAbove: undefined }); // the share is a float sum: equal to 1e-9 whatever the order
  for (const r of [g, s]) { assert.deepEqual(bare(r.values), bare(a.values)); assert.ok(Math.abs(r.values.shareAbove - a.values.shareAbove) < 1e-9); }
});
