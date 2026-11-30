// TASKS.csv #4285 (Kendal, Targeting): Add hole froze the window up to a second measuring the hole spacing. The cells are now linked lists in a flat array (a Map past
// 16 million cells) and the result is kept per traces Map. Synthetic values only: the answer is checked against a brute force over every sample.
import test from "node:test";
import assert from "node:assert/strict";
import { sampleSpacing } from "../src/lib/sampleSpacing.js";
import { traceSpacing } from "../src/lib/traceSpacing.js";

let seed = 4285;
const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
function holes(n, span, depthM) {
  const pts = [];
  for (let h = 0; h < n; h++) {
    const x = rnd() * span, y = rnd() * span, az = rnd() * 6.28;
    for (let d = 0; d < 120; d += 8) pts.push({ hole_id: "H" + h, x: x + d * 0.5 * Math.cos(az), y: y + d * 0.5 * Math.sin(az), z: -Math.min(d, depthM) * 0.87 });
  }
  return pts;
}
const near = (a, b) => { assert.equal(a.samples, b.samples); assert.ok(Math.abs(a.medianM - b.medianM) < 1e-9 && Math.abs(a.q3M - b.q3M) < 1e-9, JSON.stringify([a, b])); };
function brute(pts, maxM) {
  const d = [];
  for (const p of pts) {
    let best = Infinity;
    for (const o of pts) if (o.hole_id !== p.hole_id) best = Math.min(best, Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z));
    if (best <= maxM) d.push(best);
  }
  d.sort((a, b) => a - b);
  return d.length ? { medianM: d[d.length >> 1], q3M: d[Math.floor(0.75 * (d.length - 1))], samples: d.length } : null;
}

test("#4285 the flat-array cells give the brute-force answer (a small box)", () => {
  const pts = holes(30, 400, 120);
  assert.ok(pts.length < 1200);
  near(sampleSpacing(pts), brute(pts, 250));
});

test("#4285 the Map fallback (a box past 16 million cells) gives the brute-force answer too", () => {
  const pts = holes(12, 300, 120);
  pts.push({ hole_id: "far1", x: 20000, y: 20000, z: -2000 }, { hole_id: "far2", x: 20010, y: 20000, z: -2000 });
  const r = sampleSpacing(pts), b = brute(pts, 250);
  near(r, b);
});

test("#4285 traceSpacing keeps its answer per traces Map (the second call is the same object), and a subset is measured fresh", () => {
  const m = new Map();
  for (const p of holes(20, 300, 120)) { if (!m.has(p.hole_id)) m.set(p.hole_id, []); m.get(p.hole_id).push({ x: p.x, y: p.y, z: p.z }); }
  const a = traceSpacing(m);
  assert.ok(a && a.medianM > 0);
  assert.equal(traceSpacing(m), a);
  const sub = traceSpacing(m, { ids: ["H0", "H1"] });
  assert.notEqual(sub, a);
});
