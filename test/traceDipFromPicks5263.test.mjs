// TASKS.csv #5263 (study #5256) — a mapped fault trace with no dip of its own took the type's default (45°, dipping to one side picked by
// the trace's direction), even with core fault picks on the same fault. Now: the oriented fault picks whose plane reaches the trace (within
// a set distance, striking with it) give its dip and dip direction; else the default, said with its side. Made-up holes and faults only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { tracePickAttitude, mappedFaultAttitude, evidenceItems, faultSpec } from "../src/lib/faultEvidence.js";

const D = Math.PI / 180;
// an east-west fault trace at y = 1000 on flat ground (z 400), dipping 35 north (000): a pick at depth d below the trace sits north of it
const ground = () => 400;
const trace = [[0, 1000], [500, 1000], [1000, 1000]];
const onPlane = (x, depth, dip = 35, dipDir = 0, wobble = 0) => ({ x, y: 1000 + depth / Math.tan(dip * D), z: 400 - depth, dip: dip + wobble, azimuth: dipDir + wobble });
const f2 = [onPlane(200, 120, 35, 0, 2), onPlane(600, 90, 35, 0, -2), onPlane(800, 150)];
// a north-south fault's picks (strike 000) near the trace, and a parallel fault's picks 600 m north of it
const cross = [{ x: 500, y: 950, z: 300, dip: 70, azimuth: 90 }, { x: 520, y: 1100, z: 250, dip: 70, azimuth: 90 }];
const parallel = [{ x: 300, y: 1600 + 50 / Math.tan(35 * D), z: 350, dip: 35, azimuth: 0 }];

test("the picks of the trace's own fault give its dip and dip direction", () => {
  const a = tracePickAttitude(trace, [...f2, ...cross, ...parallel], { ground });
  assert.ok(a, "found");
  assert.equal(a.n, 3, "the three picks on its plane, not the cross fault's or the parallel fault's");
  assert.ok(Math.abs(a.dip - 35) < 1.5, `dip ${a.dip}`);
  assert.ok(Math.min(a.dipDir, 360 - a.dipDir) < 2, `dip direction ${a.dipDir}`);
});

test("no pick on its plane: none", () => {
  assert.equal(tracePickAttitude(trace, [...cross, ...parallel], { ground }), null);
  assert.equal(tracePickAttitude(trace, [], { ground }), null);
});

test("a mapped trace's dip: the map's own, else outcrop, else the core picks, else the default with its side", () => {
  const feat = (attributes) => ({ attributes: { name: "F2 fault", type: "fault", ...attributes } });
  assert.deepEqual(mappedFaultAttitude(feat({ dip: 50, dip_dir: 180 }), trace, [], 500, { picks: f2, ground }), { dip: 50, dipDir: 180, source: "map" });
  const p = mappedFaultAttitude(feat({}), trace, [], 500, { picks: f2, ground });
  assert.equal(p.source, "picks");
  assert.equal(p.n, 3);
  assert.ok(Math.abs(p.dip - 35) < 1.5 && Math.min(p.dipDir, 360 - p.dipDir) < 2);
  const d = mappedFaultAttitude(feat({}), trace, [], 500, { picks: cross, ground });
  assert.equal(d.source, "default");
  assert.equal(d.dip, 45);
  assert.ok(d.dipDir === 0 || d.dipDir === 180, "square to the trace");
});

test("the Faults pane: a mapped trace takes the picks' dip; a fault with a default-dip trace and picks solves on the picks' dip", () => {
  const mapped = [{ feature: { attributes: { name: "F2 fault", type: "fault" }, parts: [trace.map(([x, y]) => [x, y])] }, layer: { id: "L" } }];
  const picks = f2.map((p, i) => ({ ...p, type: "FLT", id: "", hole_id: `DH-25-00${i + 1}`, depth: 400 - p.z }));
  const items = evidenceItems({ picks, mapped, ground });
  const m = items.find((it) => it.kind === "mapped");
  assert.equal(m.dipSource, "picks");
  assert.ok(m.orientations.every((o) => Math.abs(o.dip - 35) < 1.5), JSON.stringify(m.orientations));
  // with no picks near it the trace keeps the default; grouped with the picks into one fault, the default orientations are left out
  const lone = evidenceItems({ mapped, ground }).find((it) => it.kind === "mapped");
  assert.equal(lone.dipSource, "default");
  const pickItem = items.find((it) => it.kind === "pick");
  const spec = faultSpec([lone, pickItem]);
  assert.ok(spec.orientations.length === pickItem.orientations.length && spec.orientations.every((o) => Math.abs(o.dip - 35) < 3), JSON.stringify(spec.orientations));
  assert.equal(faultSpec([lone]).orientations[0].dip, 45, "alone, the default stays");
});

test("the panes say a default dip with its side, and Model from map reads the core picks", () => {
  const fb = fs.readFileSync(new URL("../src/modules/viewer/FaultBuilder.jsx", import.meta.url), "utf8");
  assert.match(fb, /tr\("default dip \{d\}\/\{dir\}"/, "dip / dip direction, as geologists write it");
  const mm = fs.readFileSync(new URL("../src/components/MapModelPanel.jsx", import.meta.url), "utf8");
  assert.match(mm, /tracePickAttitude\(/);
});
