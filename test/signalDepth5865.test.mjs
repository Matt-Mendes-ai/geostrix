// TASKS.csv #5865 — the readings of a DC / IP line drawn in 3D at the depth they sense
import test from "node:test";
import assert from "node:assert/strict";
import { halfSignalDepth } from "../src/lib/signalDepth.js";

const near = (got, want, tol, name) => assert.ok(Math.abs(got - want) <= tol, `${name}: ${got} (published ${want})`);

test("the published median depths of investigation (Edwards 1977)", () => {
  near(halfSignalDepth([0, 3, 1, 2]), 0.519, 0.001, "Wenner, per a");
  near(halfSignalDepth([0, 1, 2, 3]), 0.416, 0.001, "dipole-dipole n = 1, per a");
  near(halfSignalDepth([0, 1, 3, 4]), 0.697, 0.001, "dipole-dipole n = 2, per a");
  near(halfSignalDepth([0, 1, 7, 8]), 1.73, 0.001, "dipole-dipole n = 6, per a");
  near(halfSignalDepth([0, null, 1, null]), 0.867, 0.001, "pole-pole, per a");
  near(halfSignalDepth([0, null, 1, 2]), 0.519, 0.001, "pole-dipole n = 1, per a");
  near(halfSignalDepth([-10, 10, -0.05, 0.05]) / 20, 0.19, 0.003, "Schlumberger, per L");
});

test("the order of the electrodes and the missing one make no difference; the depth grows with the array", () => {
  const d = halfSignalDepth([0, 50, 200, 250]);
  for (const r of [[50, 0, 200, 250], [0, 50, 250, 200], [200, 250, 0, 50], [250, 200, 50, 0], [1000, 1050, 1200, 1250]]) assert.ok(Math.abs(halfSignalDepth(r) - d) < 1e-6, String(r));
  const p = halfSignalDepth([0, null, 100, 150]);
  for (const r of [[null, 0, 100, 150], [0, undefined, 150, 100], [100, 150, 0, null], [100, 150, null, 0]]) assert.ok(Math.abs(halfSignalDepth(r) - p) < 1e-6, String(r));
  assert.ok(Math.abs(halfSignalDepth([0, 500, 2000, 2500]) - 10 * d) < 1e-5);
});

// the share of the signal from above z, written out on its own: the answer is checked, not the search for it
const share = ([a, b, m, n], z) => { const g = (r) => 1 / r - 1 / Math.hypot(r, 2 * z), s = (r) => 1 / r, sum = (f) => f(Math.abs(a - m)) - f(Math.abs(a - n)) - f(Math.abs(b - m)) + f(Math.abs(b - n)); return sum(g) / sum(s); };
test("gradient and Wenner beta, whose share does not rise steadily: still one depth", () => {
  let last = Infinity;
  for (const x of [0, 5, 10, 15, 18]) { // a gradient array: the depth falls from the middle to the current electrodes
    const r = [-20, 20, x - 0.5, x + 0.5], d = halfSignalDepth(r);
    assert.ok(Math.abs(share(r, d) - 0.5) < 1e-6 && d < last, `gradient at ${x}: ${d}`);
    last = d;
  }
  for (const r of [[1, 0, 2, 3], [-20, 20, 9.5, 10.5], [-10, 10, -0.5, 0.5]]) {
    let n = 0, was = -0.5;
    for (let z = 0.01; z < 400; z *= 1.003) { const v = share(r, z) - 0.5; if (v * was < 0) n++; was = v; }
    assert.equal(n, 1, `${r}: one half is passed once`);
  }
});

test("no depth where the signal cancels (no geometric factor), or two electrodes stand at one place", () => {
  assert.equal(halfSignalDepth([0, 20, 10, null]), null); // midway between the current electrodes
  assert.equal(halfSignalDepth([0, 1, 1, 2]), null);
  assert.equal(halfSignalDepth([0, null, null, null]), null);
});

test("the sample's points: at that depth, one with no depth left out; the legend says so of these and never of points saved before", async () => {
  const { ipPseudoSurveys } = await import("../src/lib/sampleGsqGeophysics.js");
  const { geophysLegendGroups, legendGroupsToItems } = await import("../src/lib/legendGroups.js");
  const { geophysTipText } = await import("../src/lib/viewer/geophysPts.js");
  const readings = [[0, 50, 100, 150], [0, 50, 200, 250], [50, 0, 0, 100]]; // the last: B and M at one electrode, a slip in the file
  const entry = { name: "L1", readings, rho: [100, 120, 90], ip: [5, 8, 6], line: { x0: "1000", y0: "2000", x1: "1100", y1: "2000", scale: "", stations: { list: [{ s: 0, z: 300 }, { s: 250, z: 300 }] } } };
  const [ip] = ipPseudoSurveys([entry], "Test", () => NaN);
  assert.equal(ip.points.length, 2);
  assert.deepEqual(ip.points.map((p) => +(300 - p.z).toFixed(1)), readings.slice(0, 2).map((r) => +halfSignalDepth(r).toFixed(1)));
  assert.deepEqual(ip.points.map((p) => p.x), [1075, 1125]); // along the line: as before
  const legend = (meta) => geophysLegendGroups({ rows: ip.points, surveys: { [ip.name]: meta } })[0];
  const { depthOf, ...older } = ip.meta;
  assert.equal(depthOf, "signal");
  assert.equal(legend(ip.meta).note, "At the depth each reading senses"); assert.equal(legend(older).note, undefined);
  assert.ok(legendGroupsToItems([legend(ip.meta)]).some(([l, , o]) => o?.note && l === "At the depth each reading senses"));
  assert.equal(legendGroupsToItems([legend(older)]).length, 1);
  assert.match(geophysTipText(ip.points[0], { [ip.name]: ip.meta }), /half of its signal/); assert.doesNotMatch(geophysTipText(ip.points[0], { [ip.name]: older }), /half of its signal/);
});

test("below the ground at each point: between the stations as the inversion's blocks have it, else from the holes around it (one mean level put them up to 16 m off)", async () => {
  const { ipPseudoSurveys, groundFromHoles } = await import("../src/lib/sampleGsqGeophysics.js"); const { lineIn3d } = await import("../src/lib/dcip3d.js");
  const readings = [[0, 50, 100, 150], [100, 150, 200, 250], [200, 250, 300, 350]], at = readings.map((r) => r.reduce((a, b) => a + b) / 4);
  const line = { x0: "1000", y0: "2000", x1: "1100", y1: "2000", scale: "", ground: "", stations: { list: [0, 100, 200, 350].map((s, i) => ({ s, x: 1000 + s, y: 2000, z: [300, 310, 340, 325][i] })) } };
  const entry = { name: "L1", readings, rho: [100, 120, 90], ip: [5, 8, 6], line, opts: {} }, ground = ([ip]) => ip.points.map((p, i) => +(p.z + halfSignalDepth(readings[i])).toFixed(1));
  assert.deepEqual(ground(ipPseudoSurveys([entry], "T", () => NaN)), [307.5, 332.5, 332.5]);
  const l3 = lineIn3d(entry, null, 28355); assert.ok(l3.ok); // the electrodes of the 3D run stand on the same ground
  const el = new Map(l3.readings.flatMap((r) => [0, 3, 6, 9].map((k) => [r[k] - 1000, r[k + 2]]))); assert.equal(el.get(100), 310); assert.equal(el.get(50), 305); assert.equal(at[0], 75);
  const flat = { ...entry, line: { ...line, stations: null } }, holes = [{ x: 1075, y: 2000, z: 143 }, { x: 9000, y: 9000, z: 88 }];
  assert.deepEqual(ground(ipPseudoSurveys([flat], "T", groundFromHoles(holes)))[0], 143); assert.deepEqual(ipPseudoSurveys([flat], "T", groundFromHoles([])), []);
});
