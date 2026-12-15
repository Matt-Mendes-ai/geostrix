// TASKS.csv #5157 (a Minex user's pinch-and-swell coal seams) — in an Erode stack a seam missing in a hole is given that hole's contact as its
// top (#1030), so it thins to nothing there. The input check (#3986) then took the same point away from the unit below, as "two surfaces at
// one spot", and the seam came back several metres thick where the logs have none (a GemPy solve: 5-5.5 m kept, against 0.5 m with the point
// back). Erode solves each top in its own field (one GemPy group per surface) and the layer-cake grids each top alone, so a shared spot is
// only removed between tops of one field: Conformable, or one package. Made-up holes and depths.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkStackInputs } from "../src/lib/gempyInputCheck.js";
import { pinchOutPoints } from "../src/lib/pinchOut.js";

// youngest first: seam A, interburden 1, seam B, interburden 2. Seam B is logged in the 4 western holes only; in the 4 eastern ones IB1 lies on IB2.
const rows = [], tops = { SA: [], IB1: [], SB: [], IB2: [] };
for (let i = 0; i < 8; i++) {
  const h = `DH-23-${String(i + 1).padStart(3, "0")}`, east = i >= 4;
  const seq = east ? [["SA", 20, 22.1], ["IB1", 22.1, 41], ["IB2", 41, 60]] : [["SA", 20, 22.1], ["IB1", 22.1, 38], ["SB", 38, 39.6], ["IB2", 39.6, 60]];
  rows.push({ hole_id: h, from: 0, to: 20, value: "SST" });
  for (const [u, from, to] of seq) { rows.push({ hole_id: h, from, to, value: u }); tops[u].push({ x: i * 100, y: (i % 2) * 80, z: 300 - from, hole_id: h, contactMd: from, srcCode: u }); }
}
const ori = [{ x: 0, y: 0, z: 280, dip: 0, azimuth: 0 }];
const stack = () => ["SA", "IB1", "SB", "IB2"].map((u) => ({ label: `Top of ${u}`, meshName: u, codes: [u], points: tops[u].map((p) => ({ ...p })), orientations: ori }));
const withPinch = () => {
  const specs = stack();
  pinchOutPoints(specs, rows).add.forEach((pts, k) => specs[k].points.push(...pts));
  return specs;
};
const pts = (r, u) => r.specs.find((s) => s.meshName === u)?.points.length;

test("#5157 the eastern holes' IB1 / IB2 contact goes to Top of SB too (the #1030 rule)", () => {
  const specs = withPinch();
  assert.equal(specs[2].points.length, 8); // 4 logged tops of SB + 4 pinch points
  assert.equal(specs[3].points.length, 8); // the 8 logged tops of IB2, 4 of them on SB's pinch points
});

test("#5157 Erode: the unit under a pinched-out seam keeps the contacts it shares with the seam's pinch points", () => {
  const r = checkStackInputs(withPinch(), { sameField: () => false });
  assert.equal(pts(r, "SB"), 8);
  assert.equal(pts(r, "IB2"), 8);
  assert.deepEqual(r.fixes.shared, []);
});

test("#5157 Erode: a seam thinner than the 0.5 m spacing keeps its floor contact", () => {
  const thin = stack();
  thin[1].points = thin[1].points.map((p) => ({ ...p, z: p.z + 1.8 })); // IB1's top 0.3 m under SA's top: a 0.3 m seam
  const r = checkStackInputs(thin, { sameField: () => false });
  assert.equal(pts(r, "IB1"), 8);
});

test("#5157 one shared field (Conformable, or one package): a shared spot still goes to the earlier top, as #3986 / #4837 had it", () => {
  const all = checkStackInputs(withPinch());
  assert.equal(pts(all, "IB2"), 4);
  assert.deepEqual(all.fixes.shared, [{ label: "Top of IB2", other: "Top of SB", n: 4 }]);
  // packages: SA / IB1 one package, SB / IB2 another: SB and IB2 share a field, IB1 and SB do not
  const pk = withPinch().map((s, k) => ({ ...s, package: k < 2 ? 0 : 1 }));
  const byPackage = checkStackInputs(pk, { sameField: (a, b) => a.package != null && a.package === b.package });
  assert.equal(pts(byPackage, "IB2"), 4);
});

test("#5157 the stack run says which tops share a field: none for Erode and the layer-cake, all for Conformable, by package otherwise", () => {
  const src = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(src, /checkStackInputs\(specs, \{ needOrientation: !cakeRun, sameField: sameFieldOf\(\{ cakeRun, relation \}\) \}\)/);
  const lib = readFileSync(new URL("../src/lib/gempyInputCheck.js", import.meta.url), "utf8");
  assert.match(lib, /export function sameFieldOf/);
});
