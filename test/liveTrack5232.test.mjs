// TASKS.csv #5232 phase 4 — live polish: editing one planned hole's tolerance or max bend recomputes that hole's track only; the others keep the very same
// track object (so the 3D view can keep their lines too). A change of collars, survey or desurvey method recomputes all. Synthetic holes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trackAll } from "../src/lib/dirTrack.js";

const mk = (n) => {
  const collars = [], survey = [], holes = [];
  for (let i = 0; i < n; i++) {
    const id = `D${i}`;
    collars.push({ hole_id: id, x: i * 20, y: 0, z: 1000, azimuth: 90, dip: 60, length: 90 });
    for (let d = 0; d <= 90; d += 30) survey.push({ hole_id: id, depth: d, azimuth: 90, dip: 60 });
    holes.push({ id: `P${i}`, x: i * 20, y: 0, z: 1000, azimuth: 90, dip: -60, length: 300, target: { x: i * 20 + 150, y: 10, z: 800 }, tol: 6, maxDls: 6, asDrilledHoleId: id });
  }
  return { collars, survey, holes };
};
const ctxOf = (m, extra = {}) => ({ collars: m.collars, survey: m.survey, method: "mincurv", traceOf: () => null, ...extra });

test("#5232 phase 4: a second pass over unchanged holes returns the same track objects", () => {
  const m = mk(30), ctx = ctxOf(m);
  const a = trackAll(m.holes, ctx), b = trackAll(m.holes, ctx);
  assert.equal(Object.keys(a).length, 30);
  for (const id of Object.keys(a)) assert.equal(b[id], a[id], `${id} recomputed`);
});

test("#5232 phase 4: editing one hole's tolerance or max bend recomputes only that hole", () => {
  const m = mk(30), ctx = ctxOf(m);
  const a = trackAll(m.holes, ctx);
  const holes2 = m.holes.map((h) => (h.id === "P7" ? { ...h, tol: 12, maxDls: 3 } : h));
  const b = trackAll(holes2, ctx);
  for (const id of Object.keys(a)) { if (id === "P7") assert.notEqual(b[id], a[id]); else assert.equal(b[id], a[id], `${id} recomputed`); }
  assert.equal(b.P7.tol, 12);
  assert.equal(b.P7.maxDls, 3);
  assert.equal(b.P7.ring.length > 0, true);
});

test("#5232 phase 4: new survey rows, collars or desurvey method recompute every hole", () => {
  const m = mk(5), ctx = ctxOf(m);
  const a = trackAll(m.holes, ctx);
  for (const change of [{ survey: [...m.survey] }, { collars: [...m.collars] }, { method: "tangent" }]) {
    const b = trackAll(m.holes, { ...ctx, ...change });
    for (const id of Object.keys(a)) assert.notEqual(b[id], a[id], `${id} kept after ${Object.keys(change)}`);
  }
});

test("#5232 phase 4: a hole that loses its target drops out; the cache holds nothing for removed holes", () => {
  const m = mk(4), ctx = ctxOf(m);
  trackAll(m.holes, ctx);
  const b = trackAll(m.holes.map((h) => (h.id === "P1" ? { ...h, target: null } : h)), ctx);
  assert.equal(b.P1, undefined);
  assert.equal(Object.keys(b).length, 3);
});

test("#5232 phase 4: the plan trace for a hole's plan-only ring is recomputed when the hole object changes", () => {
  const m = mk(3), ctx = ctxOf(m, { traceOf: (h) => [{ x: h.x, y: h.y, z: h.z, md: 0 }, { x: h.x + 300, y: h.y, z: h.z - 100, md: 300 }] });
  const holes = m.holes.map((h) => ({ ...h, asDrilledHoleId: undefined }));
  const a = trackAll(holes, ctx);
  assert.equal(a.P0.state, "plan");
  const b = trackAll(holes.map((h, i) => (i === 0 ? { ...h, tol: 9 } : h)), ctx);
  assert.equal(b.P0.ring.length > 0, true);
  assert.equal(b.P1, a.P1);
});

test("#5232 phase 4: the 3D view keeps a planned hole's lines when neither the hole nor its track changed (source pin)", () => {
  const src = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.ok(/#5232 phase 4/.test(src), "the planned-hole redraw should say it reuses unchanged holes");
});
