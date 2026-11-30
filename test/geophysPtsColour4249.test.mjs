// TASKS.csv #4249 (Kendal review, Geophysics) — with 188,200 readings drawn, switching the colour scale to Log froze the window 1.3-1.4 s (Linear 0.5-1.1 s): the build of the survey's points
// called colorForVoxelValue for every point, which sorts the stops and parses their hex strings each time (a CPU profile of the switch: colorForVoxelValue 850-1000 ms, hexToRgb 270-440 ms of
// the ~2 s). The build now compiles the colour model once (makeVoxelColorResolverRGB) and keys its colour cache by a number. Same colours; synthetic values.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { makeVoxelColorResolverRGB, colorForVoxelValue } from "../src/lib/layers.js";
import { logViridisStops } from "../src/lib/pointSurveyScale.js";
import { syncGeophysPts } from "../src/lib/viewer/geophysPts.js";
import { colorFrom } from "../src/lib/viewer/pickStandIn.js";
import { relativeTime, warmBest, timeMs } from "./helpers/loadRobust.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const hex = (q) => `#${q.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
let s = 9; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;

test("#4249 the compiled colour is the colour colorForVoxelValue gives, for log and linear stops, discrete too", () => {
  const values = Array.from({ length: 3000 }, () => 54000 + rnd() * 2500);
  const linear = { min: 54000, max: 56500, colorMode: "continuous", stops: [{ value: 54000, color: "#440154" }, { value: 55000, color: "#21908c" }, { value: 56500, color: "#fde725" }] };
  const log = { min: 54000, max: 56500, colorMode: "continuous", stops: logViridisStops(54000, 56500) };
  const discrete = { ...linear, colorMode: "discrete" };
  for (const [name, model] of [["linear", linear], ["log", log], ["discrete", discrete]]) {
    const f = makeVoxelColorResolverRGB(model);
    let bad = 0; for (const v of values) if (hex(f(v)) !== colorForVoxelValue(model, v)) bad++;
    assert.equal(bad, 0, `${name}: ${bad} of ${values.length} differ`);
  }
});

test("#4249 colouring 188,200 readings by log stops is several times cheaper than colorForVoxelValue (a ratio in this process, not a wall-clock budget)", () => {
  const n = 188200, vals = Float64Array.from({ length: n }, () => 54000 + rnd() * 2500);
  const model = { min: 54000, max: 56500, colorMode: "continuous", stops: logViridisStops(54000, 56500) };
  const oldWay = () => { let a = 0; for (let i = 0; i < n; i += 4) a += colorForVoxelValue(model, vals[i]).length; return a; }; // every 4th: 47,050 points, the old per-point cost
  const newWay = () => { const f = makeVoxelColorResolverRGB(model); let a = 0; for (let i = 0; i < n; i++) a += f(vals[i])[0]; return a; };
  // the compiled path over ALL points must cost less than the old path over a quarter of them: at least 4x per point (measured: about 20x)
  const r = relativeTime({ limit: 1, attempts: 3, ref: () => warmBest(oldWay, 2), op: () => warmBest(newWay, 2) });
  assert.ok(r.ok, r.text);
});

test("#4249 a survey built with log stops draws the colours colorForVoxelValue gives (the batch's instance colours)", () => {
  const proto = new THREE.SphereGeometry(1, 6, 4), origin = { x: 540000, y: 6040000, z: 0 };
  const rows = Array.from({ length: 400 }, (_, i) => ({ x: 540000 + i, y: 6040000 + (i % 7), z: 900, value: 54000 + (i / 400) * 2500, _src: "mag.xyz" }));
  const surveys = { "mag.xyz": { legend: { stops: logViridisStops(54000, 56500), colorMode: "continuous", min: 54000, max: 56500 } } };
  const g = new THREE.Group();
  syncGeophysPts(g, rows, { opts: {}, surveys, style: { color: null, opacity: 1, size: 1, shape: "sphere" }, proto, minR: 0.5, origin, tipOf: () => "" });
  const inst = g.children[0], col = inst.instanceColor.array;
  const model = { min: 54000, max: 56500, colorMode: "continuous", stops: logViridisStops(54000, 56500) };
  for (const i of [0, 57, 199, 399]) {
    const want = colorFrom(colorForVoxelValue(model, rows[i].value), true);
    assert.ok(Math.abs(col[i * 3] - want.r) < 1e-6 && Math.abs(col[i * 3 + 1] - want.g) < 1e-6 && Math.abs(col[i * 3 + 2] - want.b) < 1e-6, `point ${i}`);
  }
  const src = fs.readFileSync(path.join(here, "..", "src/lib/viewer/geophysPts.js"), "utf8");
  assert.match(src, /const resolve = style\.color \? null : makeVoxelColorResolverRGB\(model\)/);
  assert.doesNotMatch(src, /colorForVoxelValue\(model, v\)/, "no per-point call of the string colour function");
});
