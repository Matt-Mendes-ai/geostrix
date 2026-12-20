// TASKS.csv #5232 phase 2 — daughter holes. A daughter is a planned hole whose collar is the kick-off point on its parent's trace (planned, or the linked drilled hole's).
// Synthetic parents with analytic answers. Planned dip is negative down (the user's convention); drilled survey dip is positive down.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { daughterCollar, refreshDaughters, branchOff, adviseKickoff, daughtersOrder } from "../src/lib/daughter.js";
import { trackPlannedHole, bendTo } from "../src/lib/dirTrack.js";
import { plannedTrace } from "../src/lib/plannedTrace.js";

const RAD = Math.PI / 180;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b} (tol ${tol})`);
const parent = { id: "P", name: "P", x: 1000, y: 2000, z: 500, azimuth: 90, dip: -60, length: 300 };

test("#5232 the kick-off on a straight planned parent is the point at that depth, with the parent's attitude", () => {
  const c = daughterCollar(plannedTrace(parent), 100);
  near(c.x, 1000 + 100 * Math.cos(60 * RAD), 1e-6, "east");
  near(c.y, 2000, 1e-6, "north");
  near(c.z, 500 - 100 * Math.sin(60 * RAD), 1e-6, "elevation");
  near(c.azimuth, 90, 1e-6);
  near(c.dip, -60, 1e-6, "user convention, negative down");
});

test("#5232 a lifting parent: the daughter starts at the flattened dip", () => {
  const p = { ...parent, lift: 2 }; // dip -60 -> -58 over 100 m
  const c = daughterCollar(plannedTrace(p), 100);
  near(c.dip, -58, 0.15);
  near(c.azimuth, 90, 1e-6);
});

test("#5232 a kick-off past the end of the trace is clamped to the toe", () => {
  const c = daughterCollar(plannedTrace(parent), 999);
  near(c.x, 1000 + 300 * Math.cos(60 * RAD), 1e-6);
});

test("#5232 branchOff writes parentId, kickoffMd and the collar; one daughter per kick-off, named in order", () => {
  const d1 = branchOff(parent, 100, { holes: [parent] });
  assert.equal(d1.parentId, "P");
  assert.equal(d1.kickoffMd, 100);
  near(d1.dip, -60, 1e-6);
  assert.ok(d1.length > 0);
  const d2 = branchOff(parent, 150, { holes: [parent, { ...d1, id: "D1" }], tol: 5, maxDls: 6 });
  assert.notEqual(d1.name, d2.name);
  assert.equal(d2.tol, 5);
  assert.equal(d2.maxDls, 6);
  assert.equal(d1.id, undefined, "the store gives the id");
});

test("#5232 the daughter follows the parent: refresh re-derives the collar; unchanged -> no patches", () => {
  const d = { ...branchOff(parent, 100, { holes: [parent] }), id: "D" };
  assert.deepEqual(refreshDaughters([parent, d]), []);
  const moved = { ...parent, azimuth: 180 };
  const patches = refreshDaughters([moved, d]);
  assert.equal(patches.length, 1);
  assert.equal(patches[0][0], "D");
  near(patches[0][1].azimuth, 180, 1e-6);
  near(patches[0][1].x, 1000, 1e-6, "south, so no east shift");
  near(patches[0][1].y, 2000 - 100 * Math.cos(60 * RAD), 1e-6);
  const next = refreshDaughters([moved, { ...d, ...patches[0][1] }]);
  assert.deepEqual(next, [], "settled: nothing to do the second time");
});

test("#5232 a chain follows too (grandchild), and an orphan or a loop is left alone", () => {
  const d = { ...branchOff(parent, 100, { holes: [parent] }), id: "D", length: 200 };
  const g = { ...branchOff(d, 50, { holes: [parent, d] }), id: "G" };
  const moved = { ...parent, z: 600 };
  const patches = new Map(refreshDaughters([moved, d, g]));
  near(patches.get("D").z, 600 - 100 * Math.sin(60 * RAD), 1e-6);
  near(patches.get("G").z, 600 - 100 * Math.sin(60 * RAD) - 50 * Math.sin(60 * RAD), 1e-6);
  assert.deepEqual(refreshDaughters([{ ...d, parentId: "gone" }]), [], "orphan");
  assert.doesNotThrow(() => refreshDaughters([{ ...parent, id: "A", parentId: "B", kickoffMd: 10 }, { ...parent, id: "B", parentId: "A", kickoffMd: 10 }]), "a loop");
  assert.deepEqual(daughtersOrder([d, parent, g]).map((h) => h.id), ["P", "D", "G"], "parents first, daughters under them");
});

test("#5232 a parent linked to a drilled hole: the daughter starts on the DRILLED trace", () => {
  // drilled hole east at dip 60, azimuth drifting 0.1 deg per metre to the right; surveyed every 30 m to 150 m
  const collar = { hole_id: "DH", x: 1000, y: 2000, z: 500, azimuth: 90, dip: 60, length: 150 };
  const survey = Array.from({ length: 6 }, (_, i) => ({ hole_id: "DH", depth: i * 30, azimuth: 90 + 3 * i, dip: 60 }));
  const linked = { ...parent, asDrilledHoleId: "DH" };
  const on = refreshDaughters([linked, { ...branchOff(parent, 120, { holes: [parent] }), id: "D" }], { collars: [collar], survey });
  const c = on[0][1];
  assert.ok(c.azimuth > 90 + 8 && c.azimuth < 90 + 13, `azimuth ${c.azimuth} follows the drilled drift`);
  const past = refreshDaughters([linked, { ...branchOff(parent, 250, { holes: [parent] }), id: "D" }], { collars: [collar], survey });
  assert.deepEqual(past, [], "beyond the surveyed depth the plan is used: the planned collar already sits there");
});

test("#5232 branch advice: the kick-off depths where one bend reaches the target within the max", () => {
  // a level parent east from the origin; the target 300 m east, 20 m north. Required DLS grows with kick-off depth (a shorter chord).
  const flat = { id: "F", x: 0, y: 0, z: 0, azimuth: 90, dip: 0, length: 300 };
  const target = { x: 300, y: 20, z: 0 };
  const dlsAt = (md) => bendTo({ x: md, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, target).dls;
  const lim = dlsAt(150) * 1.0001;
  const a = adviseKickoff(plannedTrace(flat), target, lim);
  assert.equal(a.range[0], 0);
  near(a.range[1], 150, 1e-9);
  assert.equal(a.best.md, 0, "the gentlest bend is the shallowest kick-off here");
  near(a.best.dls, dlsAt(0), 1e-9);
  near(a.first.md, 0, 1e-9);
  const none = adviseKickoff(plannedTrace(flat), target, dlsAt(0) * 0.5);
  assert.equal(none.range, null, "no kick-off depth is gentle enough");
  assert.ok(none.best.dls > 0, "the best is still reported");
  const from = adviseKickoff(plannedTrace(flat), target, lim, { from: 60 });
  assert.equal(from.range[0], 60, "scanning starts at the last good survey");
});

test("#5232 tracking works on a daughter: it is a normal planned hole with a target, radius and bend", () => {
  const d = { ...branchOff(parent, 100, { holes: [parent], tol: 5, maxDls: 6 }), id: "D", target: { x: 1300, y: 2000, z: 100 } };
  const r = trackPlannedHole(d, { collars: [], survey: [], plannedPts: plannedTrace(d) });
  assert.equal(r.state, "plan");
  assert.equal(r.tol, 5);
});

test("#5232 only lazy code imports daughter.js", () => {
  const hits = [];
  const walk = (d) => { for (const n of readdirSync(d)) { const p = `${d}/${n}`; if (statSync(p).isDirectory()) walk(p); else if (/\.(jsx?|mjs)$/.test(n) && /daughter\.js["']/.test(readFileSync(p, "utf8"))) hits.push(p); } };
  walk("src");
  for (const f of hits) {
    const s = readFileSync(f, "utf8");
    assert.ok(!/^import [^\n]*daughter\.js/m.test(s), `${f} imports daughter.js statically`);
  }
});
