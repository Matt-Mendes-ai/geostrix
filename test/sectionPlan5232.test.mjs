// TASKS.csv #5232 phase 3 — rate-limited sections. A planned hole may carry `sections` [{ len (m), dls (deg per 30 m), tf (deg) }]: from the collar, each section is a circular arc
// of that dogleg bending toward the toolface it STARTS at (0 = high side, 90 = right, 180 = low side, 270 = left; the bend stays in that plane), then the hole runs straight to its length.
// lib/sectionPlan.js (lazy) builds them for a target: one arc when the bend needed is within the max, otherwise the max-rate arc to the closest approach, with the residual miss.
// Planned dip is negative down. Analytic checks only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { plannedTrace } from "../src/lib/plannedTrace.js";
import { missDistanceToTarget } from "../src/lib/holePlanning.js";
import { planSections } from "../src/lib/sectionPlan.js";
import { bendTo } from "../src/lib/dirTrack.js";

const RAD = Math.PI / 180;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b} (tol ${tol})`);
const flat = { id: "F", x: 0, y: 0, z: 0, azimuth: 90, dip: 0, length: 200 }; // level, east
const at = (pts, md) => pts.find((p) => Math.abs(p.md - md) < 1e-6);

test("#5232 a section on the high side builds a circular arc upward, then the hole runs straight", () => {
  const R = 30 / (10 * RAD); // 10 deg per 30 m
  const tr = plannedTrace({ ...flat, sections: [{ len: 90, dls: 10, tf: 0 }] });
  const e = at(tr, 90);
  near(e.x, R * Math.sin(30 * RAD), 1e-6, "east");
  near(e.z, R * (1 - Math.cos(30 * RAD)), 1e-6, "up");
  near(e.y, 0, 1e-9);
  const f = at(tr, 200);
  near(f.x - e.x, 110 * Math.cos(30 * RAD), 1e-6, "straight on at the last attitude");
  near(f.z - e.z, 110 * Math.sin(30 * RAD), 1e-6);
  near(tr[tr.length - 1].md, 200, 1e-9, "to the hole's length");
});

test("#5232 toolface 90 turns right (clockwise), 180 builds down, 270 turns left", () => {
  const R = 30 / (10 * RAD);
  const right = at(plannedTrace({ ...flat, sections: [{ len: 90, dls: 10, tf: 90 }] }), 90);
  near(right.y, -R * (1 - Math.cos(30 * RAD)), 1e-6, "south of an east hole is to its right");
  near(right.z, 0, 1e-9);
  const down = at(plannedTrace({ ...flat, sections: [{ len: 90, dls: 10, tf: 180 }] }), 90);
  near(down.z, -R * (1 - Math.cos(30 * RAD)), 1e-6);
  const left = at(plannedTrace({ ...flat, sections: [{ len: 90, dls: 10, tf: 270 }] }), 90);
  near(left.y, R * (1 - Math.cos(30 * RAD)), 1e-6);
});

test("#5232 sections in order: a straight run, then a bend; a section past the length is cut off", () => {
  const tr = plannedTrace({ ...flat, length: 100, sections: [{ len: 40, dls: 0, tf: 0 }, { len: 500, dls: 10, tf: 0 }] });
  near(at(tr, 40).x, 40, 1e-9);
  near(tr[tr.length - 1].md, 100, 1e-9);
  const R = 30 / (10 * RAD), a = 60 / R;
  near(tr[tr.length - 1].z, R * (1 - Math.cos(a)), 1e-6);
});

test("#5232 no sections: the trace is the same as before", () => {
  const a = plannedTrace({ ...flat, dip: -60, lift: 1 }), b = plannedTrace({ ...flat, dip: -60, lift: 1, sections: [] });
  assert.deepEqual(a, b);
});

const closest = (hole, target) => missDistanceToTarget(plannedTrace(hole), target).distance;

test("#5232 a bend within the max: one arc at the needed dogleg passes through the target", () => {
  for (const T of [{ x: 300, y: 20, z: 0 }, { x: 300, y: 20, z: 15 }, { x: 250, y: -30, z: -10 }]) {
    const need = bendTo({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, T);
    const p = planSections({ ...flat, target: T, maxDls: need.dls * 1.5, pastTargetM: 30 });
    assert.equal(p.sections.length, 1);
    near(p.sections[0].dls, need.dls, 1e-9);
    near(p.sections[0].len, need.arcLen, 1e-9);
    assert.ok(p.sections[0].dls <= need.dls * 1.5);
    near(p.residual, 0, 1e-9);
    near(p.length, need.arcLen + 30, 1e-9);
    near(closest({ ...flat, sections: p.sections, length: p.length }, T), 0, 1e-6, "the traced hole reaches the target exactly");
  }
});

test("#5232 no max given: the bend is whatever the target needs", () => {
  const T = { x: 300, y: 20, z: 0 };
  const p = planSections({ ...flat, target: T });
  assert.equal(p.sections.length, 1);
  near(closest({ ...flat, sections: p.sections, length: p.length }, T), 0, 1e-6);
});

test("#5232 a bend sharper than the max: the max-rate arc to the closest approach, and the residual miss, analytic", () => {
  const T = { x: 300, y: 20, z: 0 }; // 20 m to the left of a level east hole
  const need = bendTo({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, T);
  const limit = need.dls * 0.6;
  const p = planSections({ ...flat, target: T, maxDls: limit });
  assert.equal(p.sections.length, 1);
  near(p.sections[0].dls, limit, 1e-12, "never past the max");
  near(p.sections[0].tf, 270, 1e-9);
  const R = 30 / (limit * RAD), d = Math.hypot(300, 20 - R);
  near(p.residual, R - d, 1e-6, "the target is inside the turning circle by R - d");
  assert.ok(p.residual > 0);
  near(closest({ ...flat, sections: p.sections, length: p.length }, T), p.residual, 1e-3, "the traced hole gets exactly that close");
});

test("#5232 a target behind the collar: nothing to plan, said so", () => {
  const p = planSections({ ...flat, target: { x: -50, y: 5, z: 0 }, maxDls: 6 });
  assert.deepEqual(p.sections, []);
  assert.ok(p.residual > 0);
});

test("#5232 no target: null", () => {
  assert.equal(planSections({ ...flat }), null);
});

test("#5232 only lazy code imports sectionPlan.js", () => {
  const hits = [];
  const walk = (d) => { for (const n of readdirSync(d)) { const p = `${d}/${n}`; if (statSync(p).isDirectory()) walk(p); else if (/\.(jsx?|mjs)$/.test(n) && /sectionPlan\.js["']/.test(readFileSync(p, "utf8"))) hits.push(p); } };
  walk("src");
  for (const f of hits) assert.ok(!/^import [^\n]*sectionPlan\.js/m.test(readFileSync(f, "utf8")), `${f} imports sectionPlan.js statically`);
});
