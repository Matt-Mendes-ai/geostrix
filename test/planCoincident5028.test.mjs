// TASKS.csv #5028 (Codex audit 34, GS-374) — holes at one plan position: the node there takes their mean, whatever their order
import test from "node:test";
import assert from "node:assert/strict";
import { planGrid } from "../src/lib/accumulation.js";
import { near } from "./helpers/interceptRef.mjs";

const two = [{ x: 0, y: 0, gt: 1, thicknessM: 2 }, { x: 0, y: 0, gt: 9, thicknessM: 4 }, { x: 20, y: 0, gt: 3, thicknessM: 1 }];
const at0 = (pts) => { const g = planGrid(pts, { cell: 5, radius: 30 }); return [g.gt[0], g.thickness[0], Array.from(g.gt), Array.from(g.thickness)]; };

test("#5028 GT 1 and 9 at one place give 5 at the node, in either order", () => {
  const a = at0(two), b = at0([two[1], two[0], two[2]]);
  assert.ok(near(a[0], 5) && near(a[1], 3), `${a[0]} ${a[1]}`);
  assert.deepEqual([b[0], b[1]], [a[0], a[1]]);
  a[2].forEach((v, i) => assert.ok(near(v, b[2][i])));
  a[3].forEach((v, i) => assert.ok(near(v, b[3][i])));
});
