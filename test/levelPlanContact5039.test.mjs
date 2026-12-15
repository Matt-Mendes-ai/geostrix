// TASKS.csv #5039 (Codex audit 35, GS-385) — a pierce point on a contact is in the lower interval only (top included, base not), and the
// hole's last base counts: with both, the row order chose the fill
import test from "node:test";
import assert from "node:assert/strict";
import { planAssayLayers, slabRuns, piercePoints, atDepth } from "../src/lib/levelPlan.js";
import { planBuildNow } from "../src/modules/viewer/levelPlanBuild.js";

const trace = [{ md: 0, x: 0, y: 0, z: 1500 }, { md: 100, x: 0, y: 0, z: 1400 }];
const pt = (from, to, value) => ({ hole_id: "H1", color: `#00000${value}`, assay: { sym: "Au", value, from, to, u: "ppm" } });
const groups = [{ key: "assay_Au", label: "Au (ppm)", grade: true, items: [] }];

test("atDepth: the interval starting there; a base only where nothing of that kind starts", () => {
  const rows = [{ k: "a", from: 0, to: 5 }, { k: "a", from: 5, to: 10 }, { k: "b", from: 0, to: 5 }];
  const ids = (md, r = rows) => atDepth(r, md, (x) => x.k).map((x) => `${x.k}${x.from}`).sort();
  assert.deepEqual(ids(5), ["a5", "b0"]); assert.deepEqual(ids(5, [...rows].reverse()), ["a5", "b0"]);
  assert.deepEqual(ids(10), ["a5"]); assert.deepEqual(ids(2), ["a0", "b0"]); assert.deepEqual(ids(11), []);
});

test("assay colour at a shared contact is the lower sample's, in either order", () => {
  for (const rows of [[pt(0, 35, 1), pt(35, 60, 9)], [pt(35, 60, 9), pt(0, 35, 1)]]) {
    const hole = { hole_id: "H1", trace, runs: slabRuns(trace, 1460, 1470), pierce: piercePoints(trace, 1465) };
    planAssayLayers(rows, [hole], groups, null);
    assert.deepEqual(hole.pierce[0].logs.map((l) => l.color), ["#000009"]);
  }
});

function ctx(rows, points) {
  return {
    traces: [{ hole_id: "H", pts: [{ md: 0 }, { md: 100 }], wx: [0, 0], wy: [0, 0], wz: [400, 300] }], visibleHoles: {}, cache: { current: null }, layerVisible: {}, layers: {},
    layerPrimitivesFor: () => ({ intervals: rows, points }),
    isRowVisible: () => true, effectiveColor: () => "#000", effectiveLabel: (k, v) => v,
    voxelModels: [], voxelCellShown: () => true, colorForVoxelValue: () => "#000", origin: { x: 0, y: 0, z: 0 }, implicitSurfaces: [], implicitMeshes: {},
    plannedHoles: [], plannedHoleTrace: () => null, assayLegend: () => [], projectValues: () => [],
  };
}
const iv = (from, to, v) => ({ hole_id: "H", layer: "litho", from, to, color: "#000", label: `Lithology: ${v}` });
const sample = (from, to, v) => ({ hole_id: "H", color: "#000", label: `Au: ${v}`, assay: { sym: "Au", value: v, from, to, u: "ppm" } });

test("the pierce point's log and assay text on a contact, both orders; the end of the hole keeps the last interval", () => {
  const rows = [iv(0, 50, "A"), iv(50, 100, "B")], pts = [sample(45, 50, 1), sample(50, 55, 9)];
  for (const [r, p] of [[rows, pts], [[...rows].reverse(), [...pts].reverse()]]) {
    const pc = planBuildNow(ctx(r, p), 350, 5).holes[0].pierce[0];
    assert.deepEqual(pc.logs.filter((l) => l.layer === "litho").map((l) => l.label), ["Lithology: B"]);
    assert.deepEqual(pc.assays, ["Au: 9"]);
  }
  const end = planBuildNow(ctx(rows, []), 300, 5).holes[0].pierce[0];
  assert.deepEqual(end.logs.map((l) => l.label), ["Lithology: B"]);
});
