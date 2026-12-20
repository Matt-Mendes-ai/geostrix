// TASKS.csv #5270 (study #5266) — GemPy Erode went singular on a folded and faulted pile that Conformable solved. Under Erode each top is a
// series of its own, and every fault that offsets it adds a column to that series' system: the fault's block at each of the top's points,
// as a difference to the top's reference point. Two sheets of one fault put a top's points on the same sides, so their columns were equal
// and the matrix singular. A fault now offsets a series only when its column adds to those of the faults before it (#5261's step), and a
// shared field still short of columns names its top and faults when the solve fails. Made-up faults and tops only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { stackOffsetsBySides, sameBlockFaults } from "../src/lib/faultSides.js";
import { checkStackInputs } from "../src/lib/gempyInputCheck.js";
import { singularCause } from "../src/lib/gempyInputWords.js";

// vertical faults given by a trace on the ground and a dip: F's two sheets along y = 0 (west and east halves of one fault), G along x = 0
const vfault = (meshName, a, b, azimuth, offsets) => ({ meshName, label: meshName, fault: true, points: [{ ...a, z: 0 }, { ...b, z: 0 }],
  orientations: [{ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: 0, dip: 90, azimuth }], ...(offsets ? { offsets } : {}) });
const F1 = vfault("Fault: F · sheet 1", { x: -1000, y: 0 }, { x: 0, y: 0 }, 0);
const F2 = vfault("Fault: F · sheet 2", { x: 0, y: 0 }, { x: 1000, y: 0 }, 0);
const G = vfault("Fault: G", { x: 0, y: -1000 }, { x: 0, y: 1000 }, 90);
const H = vfault("Fault: H", { x: -1000, y: 500 }, { x: 1000, y: 500 }, 0); // a second east-west fault, north of F
// picks of a top in each quadrant about F and G (and both sides of H in the north)
const grid = (z, ys = [-600, -300, 300, 700, 900]) => ys.flatMap((y, j) => [-700, -400, 400, 700].map((x, i) => ({ x: x + 7 * j, y: y + 5 * i, z })));
const top = (meshName, z, ys) => ({ meshName, label: meshName, points: grid(z, ys), orientations: [{ x: 0, y: 0, z, dip: 5, azimuth: 270 }] });

test("#5270 Erode: a fault whose blocks split a top's picks as earlier faults do does not offset that top", () => {
  const tops = [top("A", 100), top("B", 50)];
  const r = stackOffsetsBySides([F1, F2, G], tops.map((t) => [t]));
  assert.equal(r[F1.meshName], null);
  assert.deepEqual(r[F2.meshName], { offsets: [], oneSided: [], sameBlocks: ["A", "B"] });
  assert.equal(r[G.meshName], null);
  assert.deepEqual(sameBlockFaults([F1, F2, G], tops), [F2.meshName]);
});

test("#5270 every fault that splits the picks its own way keeps its tops: the request is as before", () => {
  const tops = [top("A", 100), top("B", 50)];
  const r = stackOffsetsBySides([F1, G, H], tops.map((t) => [t]));
  assert.deepEqual(Object.values(r), [null, null, null]);
  assert.deepEqual(sameBlockFaults([F1, G, H], tops), []);
});

test("#5270 #5261's one-sided rule still reads first, and a fault's own list is only narrowed", () => {
  const south = top("S", 100, [-600, -300, -200]);
  const r = stackOffsetsBySides([F1, { ...F2, offsets: ["B", "Fault: G"] }, G], [[south], [top("B", 50)]]);
  assert.deepEqual(r[F1.meshName], { offsets: ["B"], oneSided: ["S"] });
  assert.deepEqual(r[F2.meshName], { offsets: ["Fault: G"], oneSided: [], sameBlocks: ["B"] });
});

test("#5270 a package (one series of several tops): each top's picks against its own reference, judged together", () => {
  const r = stackOffsetsBySides([F1, F2, G], [[top("A", 100), top("B", 50)]]);
  assert.deepEqual(r[F2.meshName], { offsets: [], oneSided: [], sameBlocks: ["A", "B"] });
});

test("#5270 a shared field short of fault blocks: the likely cause names the top and the faults", () => {
  const specs = [F1, F2, G, top("A", 100), top("B", 50)];
  const one = checkStackInputs(specs, { sameField: () => true });
  const risk = one.risks.find((k) => k.kind === "faultBlocks");
  assert.ok(risk, JSON.stringify(one.risks));
  assert.deepEqual(risk.faults, [F2.meshName]);
  const cause = singularCause([risk]);
  assert.match(cause, /Fault: F · sheet 2/);
  assert.match(cause, /A/);
  // Erode after A: the field's faults are narrowed, so nothing is left to say; full-rank faults say nothing either
  assert.equal(checkStackInputs([F1, { ...F2, offsets: [] }, G, top("A", 100), top("B", 50)], { sameField: () => false }).risks.some((k) => k.kind === "faultBlocks"), false);
  assert.equal(checkStackInputs([F1, G, H, top("A", 100)], { sameField: () => true }).risks.some((k) => k.kind === "faultBlocks"), false);
});

test("#5270 wiring: the stack records sameBlocks in offsetsDropped and says it like #5261's line", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(src, /offsetsDropped = \[\.\.\.sides\[f\.meshName\]\.oneSided, \.\.\.\(sides\[f\.meshName\]\.sameBlocks \|\| \[\]\)\]/);
  assert.match(src, /\{fault\} does not offset \{tops\}: no blocks of its own there\./);
});
