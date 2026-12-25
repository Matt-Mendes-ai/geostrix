// TASKS.csv #4107 (Every action does something; side 1: Targeting + Maps) — a lasting smoke test that FAILS when a main action adds nothing.
// Two guards:
//  1. WIRING — a component that calls a callback prop optionally (`onBuild?.()`) while a place that uses it does not pass it is a button that does nothing and says nothing: the #4103 Faults > Build
//     (a dropped `addWorldMeshSurface` prop; it built nothing from v0.2.9 to v0.2.15). Every .jsx under src/ is scanned; the scanner itself is proved on a synthetic copy of that bug.
//  2. THE ACTION TABLE — each main action of the Targeting and Maps tabs, run on synthetic input through the same library code the button calls, must hand back something (rows, a trace, a grid with values,
//     a file with content). An action that gives back zero rows / an empty grid / an empty file fails here by name, so a regression that makes it build nothing cannot pass CI.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanOptionalProps } from "./helpers/optionalPropScan.mjs";
import { solveOrientationToTarget, solveWithDeviation } from "../src/lib/holePlanning.js";
import { plannedTrace } from "../src/lib/plannedTrace.js";
import { holePattern } from "../src/lib/plannedPattern.js";
import { rigRows, rigKML, rigGPX } from "../src/lib/rigExport.js";
import { undrilledZones } from "../src/lib/undrilledZones.js";
import { evidenceGrid, evidenceExtent, distanceEvidence, membership, fuzzyCombine, scoreTop, weights, posterior, topCells } from "../src/lib/evidence.js";
import { gridSamples } from "../src/lib/sampleGrid.js";
import { applyGridFilter } from "../src/lib/gridFilters.js";
import { terrainDerivativeValues } from "../src/lib/hillshade.js";
import { fitAffine, forwardMap } from "../src/lib/georef.js";
import { nodeGridAreaBbox } from "../src/lib/rasterRows.js";
import { boundaryAreaHectares } from "../src/lib/geoprocessing.js";

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
const jsx = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? jsx(path.join(d, e.name)) : /\.jsx$/.test(e.name) ? [path.join(d, e.name)] : []));

// ============================ 1. wiring ============================
test("wiring scanner: finds the #4103 bug (an optionally-called prop a use site leaves out) and passes a correct one", () => {
  const def = `export default function Faults({ onBuild, onClose, label }) { return <button onClick={() => { onBuild?.(label); onClose(); }}>Build</button>; }`;
  const bad = scanOptionalProps([{ rel: "a/Faults.jsx", src: def }, { rel: "a/Pane.jsx", src: `export const Pane = () => <Faults label="x" onClose={() => {}} />;` }]);
  assert.equal(bad.length, 1); assert.match(bad[0], /<Faults>.*does not pass: onBuild/);
  const good = scanOptionalProps([{ rel: "a/Faults.jsx", src: def }, { rel: "a/Pane.jsx", src: `export const Pane = () => <Faults label="x" onBuild={go} onClose={() => {}} />;` }]);
  assert.deepEqual(good, []);
  const spread = scanOptionalProps([{ rel: "a/Faults.jsx", src: def }, { rel: "a/Pane.jsx", src: `export const Pane = (p) => <Faults {...p} />;` }]);
  assert.deepEqual(spread, [], "a use that spreads props is not judged");
  const arrow = scanOptionalProps([{ rel: "a/B.jsx", src: `const B = ({ onGo }) => <i onClick={() => onGo?.()} />; export const P = () => <B />;` }]);
  assert.equal(arrow.length, 1, "an arrow component is scanned too");
});

// Uses that leave a callback out ON PURPOSE (each with its reason); a line here that no longer matches anything fails too, so the list cannot go stale.
const ALLOWED = {
  "src/components/SectionWindow.jsx <SectionSVG> onLeftOut, onWindow, onAutoVE, onMoveLabel": "Compare's B section (#5302) is read-only, under the A section: the toolbar's labels count, zoom window and VE are A's",
  "src/components/SectionFigure.jsx <SectionReport> onAutoVE": "a sheet's drawing takes its vertical exaggeration with its scale (#5705): there is no automatic one to hand back",
  "src/components/SectionGeorefModal.jsx <SectionLinePlan> onDrawn, onPick": "a read-only locator map: it neither draws a line nor picks a section (drawing is false)",
  "src/components/SectionTabs.jsx <SectionWindow> onUnsaved": "the stand-alone window has no tabId, and onUnsaved is only called for a tab",
};
test("wiring: no component in src/ is used without a callback prop it calls optionally (bar the listed read-only uses)", () => {
  const rows = scanOptionalProps(jsx(SRC).map((f) => ({ rel: path.relative(path.join(SRC, ".."), f).replace(/\\/g, "/"), src: fs.readFileSync(f, "utf8") })));
  const key = (r) => r.replace(/:\d+ /, " ").replace(/ \(defined [^)]*\) does not pass:/, "");
  const left = rows.filter((r) => !(key(r) in ALLOWED));
  assert.deepEqual(left, [], `a prop the component calls with ?.() is missing at a use site, so that action does nothing (the #4103 bug): ${left.join("; ")}`);
  const seen = new Set(rows.map(key)); for (const k of Object.keys(ALLOWED)) assert.ok(seen.has(k), `the allowed use "${k}" is gone: remove it from ALLOWED`);
});

// ============================ 2. the action table ============================
const plane = (x, y) => 2 * x + 3 * y + 10;
const box = (x0, x1, y0, y1, z0, z1) => ({
  positions: new Float64Array([x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1]),
  indices: new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 1, 2, 6, 1, 6, 5, 3, 0, 4, 3, 4, 7]),
});
const finiteCount = (a) => { let n = 0; for (let k = 0; k < a.length; k++) if (Number.isFinite(a[k])) n++; return n; };
const samples = []; for (let x = 0; x <= 1000; x += 100) for (let y = 0; y <= 800; y += 100) samples.push({ x, y, values: { v: plane(x, y) } });
const planned = { name: "P1", x: 521000, y: 5538630.9, z: 300, azimuth: 90, dip: -60, length: 100 };
const rigs = () => rigRows([planned, { ...planned, name: "P2", x: 521100 }], 26910, "2026-06-01", (h) => plannedTrace(h));
const terrain = (() => { const w = 21, h = 21, z = new Float32Array(w * h); for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) z[r * w + c] = 100 - 0.5 * c * 10; return { w, h, z }; })();

// [tab, tool > action, how many things it made (must be above 0)]
const ACTIONS = [
  ["Targeting", "Planned holes > aim at a target (azimuth / dip / length)", () => (solveOrientationToTarget({ x: 0, y: 0, z: 0 }, { x: 100, y: 100, z: -100 }) ? 1 : 0)],
  ["Targeting", "Planned holes > aim through lift / drift", () => (Number.isFinite(solveWithDeviation({ x: 0, y: 0, z: 0 }, { x: 100, y: 200, z: -150 }, { lift: 2, drift: 1 })?.length) ? 1 : 0)],
  ["Targeting", "Planned holes > the hole's trace (preview in the 3D view)", () => plannedTrace(planned).length - 1],
  ["Targeting", "Planned holes > Line / grid of holes", () => holePattern({ x: 0, y: 0, bearingDeg: 90, spacing: 25, count: 4, lineSpacing: 50, lineCount: 2 }).holes.length],
  ["Targeting", "Export planned holes > CSV (rig rows)", () => rigs().length],
  ["Targeting", "Export planned holes > KML", () => (rigKML(rigs(), "Plan").match(/<Placemark>/g) || []).length],
  ["Targeting", "Export planned holes > GPX", () => (rigGPX(rigs()).match(/<wpt /g) || []).length],
  ["Targeting", "Undrilled zones > Find", () => undrilledZones({ solid: box(0, 100, 0, 100, 900, 1000), traces: [[{ x: 50, y: 50, z: 1200 }, { x: 50, y: 50, z: 800 }]], coverM: 25, cellM: 5 }).zones.length],
  ["Targeting", "Evidence overlay > the grid of the chosen area", () => { const g = evidenceGrid({ extent: evidenceExtent("box", {}, [0, 0, 1000, 800]), cellSize: 50 }); return g ? g.nx * g.ny : 0; }],
  ["Targeting", "Evidence overlay > distance-to-feature evidence", () => { const g = evidenceGrid({ extent: [0, 0, 1000, 800], cellSize: 50 }); return finiteCount(distanceEvidence(g, [[[500, 400], [500, 400]]])); }],
  ["Targeting", "Evidence overlay > membership and fuzzy score", () => { const m = membership([0, 5, 10], { shape: "increasing", low: 0, high: 10 }); return finiteCount(fuzzyCombine([m, m], "gamma", 0.9)); }],
  ["Targeting", "Evidence overlay > weights of evidence and the posterior map", () => { const w = weights(20, 8, 100, 10), v = new Float32Array(100), D = new Uint8Array(100); for (let i = 0; i < 20; i++) v[i] = 1; const P = posterior([{ values: v, cutoff: 1, direction: "increasing", ...w }], new Uint8Array(100).fill(1), 100, 10); return finiteCount(P.prob); }],
  ["Targeting", "Evidence overlay > the best cells (targets) from a score", () => { const g = { nx: 10, ny: 10, x0: 0, yTop: 90, dx: 10, dy: 10 }, s = new Float32Array(100); for (let k = 0; k < 100; k++) s[k] = k / 100; return topCells(s, g, { n: 3 }).length; }],
  ["Maps", "Gridding > minimum curvature", () => finiteCount(gridSamples(samples, "v", { cellM: 50, method: "mincurv", tension: 0, blankM: 0 }).grid.values)],
  ["Maps", "Gridding > inverse distance", () => finiteCount(gridSamples(samples, "v", { cellM: 50, method: "idw", power: 2, blankM: 0 }).grid.values)],
  ["Maps", "GeoTIFF / GXF > the filters (upward continuation, 1VD)", () => {
    const nx = 32, ny = 32, v = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[j * nx + i] = Math.cos(i / 3);
    const out = applyGridFilter({ nx, ny, dx: 10, dy: 10, values: v }, "upward", { height: 30 }); let changed = 0; for (let k = 0; k < v.length; k++) if (Math.abs(out.values[k] - v[k]) > 1e-4) changed++; return changed;
  }],
  ["Maps", "GeoTIFF / GXF > a node grid's extent", () => nodeGridAreaBbox(100, 200, 10, 10, 5, 4).filter(Number.isFinite).length],
  ["Maps", "Terrain > slope and aspect from the ground", () => finiteCount(terrainDerivativeValues("slope", terrain.z, terrain.w, terrain.h, 10, 10)) + finiteCount(terrainDerivativeValues("aspect", terrain.z, terrain.w, terrain.h, 10, 10))],
  ["Maps", "Georeference > the fit from control points", () => { const t = fitAffine([{ px: 0, py: 0, x: 10, y: 20 }, { px: 100, py: 0, x: 60, y: 20 }, { px: 0, py: 100, x: 10, y: -30 }]); const m = forwardMap(t, 50, 50); return Number.isFinite(m.x) && Number.isFinite(m.y) ? 1 : 0; }],
  ["Maps", "Boundaries / Claims > the area of a boundary", () => boundaryAreaHectares([[{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }]])],
];

for (const [tab, action, run] of ACTIONS)
  test(`#4107 ${tab}: ${action} gives back something (never nothing)`, () => {
    const made = run();
    assert.ok(made > 0, `${tab} > ${action} made nothing (${made}): the button would do nothing`);
  });

test("#4107 the action table covers both tabs and every export of the planned holes", () => {
  assert.ok(ACTIONS.some((a) => a[0] === "Targeting") && ACTIONS.some((a) => a[0] === "Maps"));
  for (const k of ["CSV", "KML", "GPX"]) assert.ok(ACTIONS.some((a) => a[1].includes(`> ${k}`)), `export ${k} is in the table`);
});
