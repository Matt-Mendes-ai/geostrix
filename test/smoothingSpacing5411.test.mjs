// TASKS.csv #5411 — a 3D DC / IP request carries the survey's electrode spacing, so the engine can smooth cells finer than half
// of it (tests/test_dcip3d.py test_smoothing_floor); the run's record says what was used
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lineIn3d, suggest3d, surveySpacing, build3dRequest } from "../src/lib/dcip3d.js";
import { parseElectrodeArrayText, suggestArrayMesh, buildArrayRequest, selectArrayReadings, halfSpaceFactor } from "../src/lib/dcipArray.js";

const line = (name, y, step) => ({
  name, readings: [[0, null, step, 2 * step], [step, null, 2 * step, 3 * step]], rho: [100, 110], ip: [5, 6],
  line: { x0: "1000", y0: String(y), x1: String(1000 + 4 * step), y1: String(y), scale: "", ground: "750", stations: null }, opts: {},
});
const header = `# Project Information #
Client: Test
# Properties Calculated Parameters #
Calculated Mx Start-End Time (ms):200-1800
# Headers' Description #
Units: Metres NAD83 UTM 10N
`;
const cols = ["readingID", "C1_E", "C1_N", "C1_Z", "C2_E", "C2_N", "C2_Z", "P1_E", "P1_N", "P1_Z", "P2_E", "P2_N", "P2_Z", "Vp", "I", "Ra", "Ra_error", "Ra_deleted", "P", "Mx", "Mx_error", "Mx_error_adjusted", "Mx_deleted"];
// a 300 x 300 m receiver grid, diamond dipoles of 141 m, a remote C2 1.5 km away, two current positions
const remote = [5000, 3000, 990];
const rows = [];
let id = 1;
for (const c1 of [[3100, 3100, 1000], [3200, 3150, 1002]]) for (const [m, n] of [[[3000, 3000, 1001], [3100, 3100, 1003]], [[3100, 3000, 1001], [3200, 3100, 1003]], [[3000, 3100, 1001], [3100, 3200, 1003]], [[3200, 3200, 1000], [3300, 3300, 1004]]]) {
  const g = halfSpaceFactor(c1, remote, m, n);
  const ra = 120 + id, P = g * ra;
  rows.push([id, ...c1, ...remote, ...m, ...n, P * 1000, 1000, ra, 0.08 * ra, id === 3 ? 1 : 0, P, 2 + id / 10, 0.3, 0.4, id === 5 ? 1 : 0]);
  id++;
}
rows.push([id, 3100, 3100, 1000, ...remote, 3000, 3000, 1001, 3100, 3100, 1003, -5, 1000, -40, 3, 0, -0.005, 1, 0.3, 0.4, 0]); // negative Ra
const text = header + cols.map((c) => c.padStart(12)).join(" ") + "\n" + rows.map((r) => r.map((v) => String(v).padStart(12)).join(" ")).join("\n") + "\n";

const opts = { core: 10, depth: 100, pct: "5", floor: "1", ipPct: "5", ipFloor: "1" };

test("#5411 two spacings: the smaller one goes to the engine, the one the default cell comes from", () => {
  const lines = [lineIn3d(line("a", 5100, 100), null), lineIn3d(line("b", 5200, 50), null)];
  assert.ok(lines.every((l) => l.ok));
  assert.equal(surveySpacing(lines), 50);
  const r = build3dRequest(lines, null, opts);
  assert.equal(r.spacing, 50);
  const s = suggest3d(lines);
  assert.equal(s.coarse ?? s.core, r.spacing);
  assert.equal(surveySpacing([{ spacing: null }]), null);
});

test("#5411 a 3D array: the receiver dipole, and a default run is never finer than half of what is sent", () => {
  for (let d = 10; d <= 600; d += 1) assert.ok(suggestArrayMesh({ dipoleM: d }).core >= Math.min(d, 2 * suggestArrayMesh({ dipoleM: d }).core) / 2, String(d));
  const p = parseElectrodeArrayText(text);
  const r = buildArrayRequest(p, selectArrayReadings(p).idx, { ...opts, core: 50 });
  assert.equal(r.spacing, Math.min(p.dipoleM, 2 * suggestArrayMesh(p).core));
});

test("#5411 both 3D panels record the spacing sent and the smoothing length the engine used", () => {
  for (const file of ["Dcip3dPanel.jsx", "Dcip3dArrayPanel.jsx"]) {
    const s = readFileSync(new URL(`../src/components/${file}`, import.meta.url), "utf8");
    assert.match(s, /electrodeSpacingM: req\.spacing/, file);
    assert.match(s, /smoothingLengthM: result\.mesh\.smoothingM/, file);
  }
});
