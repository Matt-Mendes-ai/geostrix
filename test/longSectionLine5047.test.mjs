// TASKS.csv #5047 (Codex audit 35, GS-393) — pierce points in one line (or two of them) have an outline with no area: every node was left
// out. They are masked by distance instead, and the control says so
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { sectionGrids } from "../src/lib/longSection.js";

const q = (along) => ({ along, elev: 0, gt: 6, thick: 2, hole_id: `H${along}` });

test("three points in a line, and two points, are estimated out to the search radius", () => {
  for (const points of [[q(0), q(10), q(20)], [q(0), q(20)]]) {
    const g = sectionGrids(points, { cell: 5, radius: 12 });
    assert.ok(g.estimated > 0, String(g.estimated));
    assert.equal(g.maskM, 12); assert.deepEqual(g.hull, []);
  }
});

test("an outline with an area still masks by the outline", () => {
  const g = sectionGrids([q(0), q(20), { ...q(10), elev: 10 }], { cell: 5, radius: 30 });
  assert.equal(g.maskM, 0); assert.ok(g.hull.length >= 3 && g.estimated > 0);
});

test("the figure's caption and the control follow the grid's mask, and an empty section is not exported", () => {
  const c = fs.readFileSync("src/components/LongSectionGT.jsx", "utf8");
  assert.match(c, /if \(grid\.maskM > 0 && maskKind !== "distance"\) setMaskKind\("distance"\);/);
  assert.match(c, /contours stop \$\{grid\.maskM > 0 \?/);
  assert.match(c, /const drawn = !!fig && !stale && fig\.grid\.estimated > 0;/); // #5779: the exports and Add to Layout ask for it
  assert.match(c, /const menu = fig && fig\.grid\.estimated > 0 && \(/);
});
