// TASKS.csv #5990 — what Grade estimation shows of a surface its search follows: the blocks in reach counted before the run, the level line and the plan; and what a model's card, a
// shell's export and a comparison say of it afterwards
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { alongPlan, levelLine, reachAnswer } from "../src/lib/alongPlan.js";
import { reachSummary } from "../src/lib/blockReach.js";
import { surfaceFrame, surfaceReachMask } from "../src/lib/surfaceFrame.js";
import { provenanceLines } from "../src/lib/meshExport.js";
import { blockModelParamLines } from "../src/lib/blockModelExport.js";
import { shellComparison } from "../src/lib/shellCompare.js";
import { notForTonnes, staleText } from "../src/lib/alongText.js";
import { alongStale } from "../src/lib/alongSurface.js";

// a sheet bent along x: z = h(x), 20 m triangles
const H = (x) => 60 * Math.sin(x / 90);
function sheet(h, { from = -300, to = 300, step = 20 } = {}) {
  const n = (to - from) / step + 1, V = [], I = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) V.push(from + i * step, from + j * step, h(from + i * step));
  for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) { const a = i + n * j; I.push(a, a + 1, a + n + 1, a, a + n + 1, a + n); }
  return { vertices: Float64Array.from(V), indices: Uint32Array.from(I), across: 6 };
}
const S = sheet(H), cube = (c) => ({ dx: c, dy: c, dz: c }), xy = [[-120, 0], [-40, 40], [40, -40], [120, 0]];
const traces = xy.map(([x, y]) => [{ x, y, z: H(x) + 30 }, { x, y, z: H(x) - 30 }]), bounds = { xmin: -200, xmax: 200, ymin: -120, ymax: 120, zmin: -150, zmax: 150 };
const ask = (more) => ({ traces, bounds, cell3: cube(10), radius: 60, budget: 1e6, from: 10, surface: S, ...more });

test("with no surface the answer is the one the count gave before", () => {
  const a = { traces, bounds, cell3: cube(10), radius: 60, budget: 2000, maxBudget: 9000, from: 10, footprint: true, fit10: true };
  assert.deepEqual(reachAnswer(a), reachSummary(a));
});

test("the blocks in reach along a surface are the ones found by asking every block about every point of the holes", () => {
  const got = reachAnswer(ask()), f = surfaceFrame(S, S), P = traces.flatMap(([a, b]) => { const n = Math.ceil((a.z - b.z) / 1); return Array.from({ length: n + 1 }, (_, i) => f(a.x, a.y, a.z + ((b.z - a.z) * i) / n)); });
  let n = 0; for (let x = -195; x < 200; x += 10) for (let y = -115; y < 120; y += 10) for (let z = -145; z < 150; z += 10) { const q = f(x, y, z); if (P.some((p) => Math.hypot(...p.map((v, k) => v - q[k])) <= 60)) n++; }
  assert.ok(n > 1500, String(n)); assert.ok(got.reach >= n, `${got.reach} of ${n}: never one too few`); assert.ok(got.reach <= 1.1 * n, `${got.reach} of ${n}`);
  assert.equal(got.fitCell, null); assert.equal(got.tooBig, false);
});

test("over the budget, the cell it offers fits and the next smaller half metre does not", () => {
  const most = 1500, r = reachAnswer(ask({ budget: most, footprint: true })), f = surfaceFrame(S, S), count = (c) => reachAnswer(ask({ cell3: cube(c) })).reach;
  assert.ok(r.reach > most && r.fitCell > 10); assert.ok(count(r.fitCell) <= most);
  assert.ok(count(r.fitCell - 1.5) > most, "no much smaller cell fits either");
  assert.ok(r.footprint, "the plan of the blocks"); assert.ok(f.across === 6);
});

test("a grid of over half a million blocks, counted on wider blocks, is within 3 % of every block counted", () => {
  const cell = cube(3), P = []; for (const [a, b] of traces) for (let z = b.z; z <= a.z; z += 1) P.push({ x: a.x, y: a.y, z });
  const every = surfaceReachMask(P, bounds, cell, 60, surfaceFrame(S, S)); assert.ok(every.total > 500000);
  const got = reachAnswer(ask({ cell3: cell, budget: 50000 })).reach; assert.ok(got > 60000, "well over the budget: the quick count");
  assert.ok(Math.abs(got / every.reach - 1) < 0.03, `${got} against ${every.reach}`);
  const close = reachAnswer(ask({ cell3: cell, budget: Math.round(every.reach * 1.02) })).reach; assert.equal(close % 1, 0); assert.ok(Math.abs(close / every.reach - 1) < 0.01, "near the budget every block is counted");
});

test("the level line lies on the surface, whole", () => {
  const cut = levelLine(S, 30.5); assert.ok(cut.length > 50);
  for (const seg of cut) for (const p of seg) assert.ok(Math.abs(H(p.x) - 30.5) < 1.2, `x ${p.x}`);
  const len = cut.reduce((s, [a, b]) => s + Math.hypot(a.x - b.x, a.y - b.y), 0), crossings = Array.from({ length: 60 }, (_, i) => (H(-300 + 10 * i) - 30.5) * (H(-290 + 10 * i) - 30.5) < 0).filter(Boolean).length;
  assert.ok(Math.abs(len / (600 * crossings) - 1) < 0.02, `${len} m for ${crossings} crossings of 600 m`);
  assert.deepEqual(levelLine(S, 1000), []);
});

test("the plan is at the level where the most holes have ore, one point a hole, and its bent search follows the surface", () => {
  const up = sheet((x) => 8 * x), P = []; // steep: a level cuts it in one line
  for (let h = 0; h < 6; h++) for (let z = -40; z <= 40; z += 2) P.push({ x: z / 8, y: 30 * h - 75, z, value: Math.abs(z - (h < 4 ? 12 : -30)) < 3 ? 5 : 0.1, hole_id: `H${h}` });
  const r = alongPlan(up, P, 1, 40); assert.ok(Math.abs(r.levelM - 12) <= 5, `level ${r.levelM}`); assert.equal(r.ore.length, 4);
  const R = r.raster; let wide = 0, tall = 0; for (let i = 0; i < R.nx; i++) { if (R.values[i + R.nx * 45]) wide++; if (R.values[45 + R.nx * i]) tall++; }
  assert.equal(R.mode, "soft"); assert.ok(tall > 4 * wide, `${tall} along it, ${wide} across it`);
  assert.equal(alongPlan(up, P, 1, 0).raster, null); assert.equal(alongPlan(up, P, 99, 40), null);
});

test("a surface changed or gone is said, for a shell and for a model, and the model is kept", () => {
  const rec = { id: "s", name: "Vein", print: "x", points: 4 }; assert.equal(alongStale(rec, []), "gone");
  assert.match(staleText(rec, "gone"), /^"Vein" is gone\. This shell stays/); assert.match(staleText(rec, "gone", true), /This model stays/); assert.match(staleText(rec, "changed"), /has changed: run again/);
  assert.match(notForTonnes(), /too thick: not for tonnes/);
});

test("a shell's export names the surface and says it is not for tonnes; one with no surface says neither", () => {
  const rec = { id: "s", name: "Vein", points: 900, alongM: 90, acrossM: 15 }, lines = (p) => provenanceLines("Shell", { tool: "numeric grade shell", element: "Au", cutoff: 1, ...p }).join("\n");
  const w = lines({ cellSize: 5, searchAlong: rec }); assert.match(w, /along the surface "Vein" \(900 points, as it was then\): 90 m along it, 15 m across/); assert.match(w, /not for tonnes/);
  assert.doesNotMatch(lines({ cellSize: 5 }), /not for tonnes|along the surface/);
});

test("a block model's file says the same, and a shell along a surface is not compared with a model along none", () => {
  const rec = { id: "s", name: "Vein", points: 900, alongM: 90, acrossM: 15 }, model = (params) => ({ name: "M", cells: [{ x: 0, y: 0, z: 0, dx: 10, dy: 10, dz: 10, value: 2 }], params: { tool: "grade estimation", element: "Au", ...params } });
  assert.match(blockModelParamLines(model({ searchAlong: rec })).join("\n"), /searchAlong: "Vein" \(900 points, as it was then\): 90 m along it, 15 m across\. Thin lodes come out too thick: not for tonnes/);
  assert.doesNotMatch(blockModelParamLines(model({})).join("\n"), /searchAlong|not for tonnes/);
  const V = [0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10], I = [0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3], shell = (more) => ({ id: "a", name: "Shell", closure: "natural", vertices: V, indices: I, params: { tool: "numeric grade shell", element: "Au", cutoff: 1, ...more } });
  assert.ok(shellComparison(model({}), [shell({})])); assert.equal(shellComparison(model({}), [shell({ searchAlong: rec })]), null); assert.ok(shellComparison(model({ searchAlong: rec }), [shell({ searchAlong: rec })]));
});

test("the card's row, the word beside Density and both tools use the same sentences", () => {
  const read = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  assert.match(read("components/AlongRecord.jsx"), /if \(tonnes\) return <NotForTonnes \/>/);
  assert.match(read("modules/viewer/SidePanelModel.jsx"), /<AlongRecord params=\{s\.params\} tonnes/); assert.match(read("components/BlockModelCard.jsx"), /<NotForTonnes/);
  assert.match(read("modules/viewer/voxelShellRun.js"), /params\.searchAlong = whole\.params\.searchAlong/, "a shell cut from such a model is as thick");
  assert.match(read("components/GradeEstimationModal.jsx"), /follow && method === "ok" && vgFromSaved/, "a variogram from the Variogram window was not measured along the surface");
});
