// TASKS.csv #5294 (a user, on the 3D View's "Your data" card: the drill holes in the little block were "all f'd up") — the block figure drew each hole on the block's
// front face from its top edge, with a second set of collars (and pins standing up from them) on the top at the other end, one of them past the top's back edge. The
// holes are now one geometry (src/help/diagrams/figureBlock.js): a collar ON the top surface, a trace that goes down from it INSIDE the box, every hole leaning the same way,
// nothing outside the block's outline. SYNTHETIC geometry only. #5293 — the "Your data" fold on the same card opens with the card.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { BLOCK_TOP, BLOCK_OUTLINE, BLOCK_H, BLOCK_SETS, HOLE_LEAN, drillHole, topPoint, insidePolygon } from "../src/help/diagrams/figureBlock.js";
// a hole with its collar, end and where it ends in v
const drillHoles = (list) => list.map(([u, v, len]) => { const at = drillHole([u, v, len]); return { u, v, len, at, collar: at(0), end: at(1), vEnd: v + HOLE_LEAN * len }; });

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const SETS = Object.entries(BLOCK_SETS);

test("#5294 the sets are the ones the pictures draw: the drop box, the assay plot, the section, the Help's support and lands", () => {
  assert.deepEqual(Object.keys(BLOCK_SETS).sort(), ["drop", "lands", "plot", "section", "support"]);
  assert.equal(BLOCK_SETS.drop.length, 3);
});

test("#5294 every collar is on the top surface, inside its edges (not on one, not past one)", () => {
  for (const [name, list] of SETS) for (const h of drillHoles(list)) {
    assert.ok(insidePolygon(h.collar, BLOCK_TOP, 3), `${name}: collar ${h.collar.map((v) => v.toFixed(1))} is on the top surface`);
    assert.deepEqual(h.collar, topPoint(h.u, h.v));
  }
});

test("#5294 every trace is inside the box: u, v and depth in range at both ends, and the screen path inside the block's outline", () => {
  for (const [name, list] of SETS) for (const h of drillHoles(list)) {
    for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      const [x, y] = h.at(f);
      assert.ok(insidePolygon([x, y], BLOCK_OUTLINE, 1.5), `${name}: ${f} of the way down is inside the outline (${x.toFixed(1)}, ${y.toFixed(1)})`);
    }
    assert.ok(h.len > 8 && h.len <= BLOCK_H - 4, `${name}: ends inside the block's depth (${h.len} of ${BLOCK_H})`);
    assert.ok(h.u >= 0 && h.u <= 100 && h.v >= 0 && h.vEnd <= 100, `${name}: within the top's square at the collar and at the end (v ${h.v} to ${h.vEnd})`);
    assert.ok(h.end[1] > h.collar[1], `${name}: goes down`);
  }
});

test("#5294 the dips are consistent: every hole of every picture leans the same way, by the same amount per metre of depth", () => {
  const lean = (h) => (h.vEnd - h.v) / h.len;
  const all = SETS.flatMap(([, list]) => drillHoles(list));
  assert.ok(all.length >= 10);
  for (const h of all) assert.ok(Math.abs(lean(h) - lean(all[0])) < 1e-9 && lean(h) > 0.1 && lean(h) < 0.7);
});

test("#5294 holes of one picture do not touch each other, and none reaches the assay plot's inset or the Help's ground marks", () => {
  for (const [name, list] of SETS) {
    const hs = drillHoles(list);
    for (let a = 0; a < hs.length; a++) for (let b = a + 1; b < hs.length; b++) {
      for (const f of [0, 0.2, 0.4, 0.6, 0.8, 1]) assert.ok(Math.abs(hs[a].at(f)[0] - hs[b].at(f)[0]) >= 12 || Math.abs(hs[a].at(f)[1] - hs[b].at(f)[1]) >= 12, `${name}: holes ${a} and ${b} are apart at ${f}`);
    }
  }
  for (const h of drillHoles(BLOCK_SETS.plot)) for (const f of [0, 0.5, 1]) { const [x, y] = h.at(f); assert.ok(!(x > 168 && y < 46), "the ternary inset (x 172-222, y 0-37, with its shadow) stays clear"); }
});

test("#5294 the startup chunk gets only the small module: DropDiagram imports blockHoles.js, never figureBlock.js (a module goes into a chunk whole: 1.1 kB of Help-only code in the entry)", () => {
  assert.match(read("../src/components/DropDiagram.jsx"), /from "\.\.\/help\/diagrams\/blockHoles\.js"/);
  assert.ok(!/figureBlock/.test(read("../src/components/DropDiagram.jsx").replace(/\/\/[^\n]*/g, "")), "no figureBlock import in the startup graph");
  assert.ok(read("../src/help/diagrams/blockHoles.js").split("\n").every((l) => !/^import /.test(l)), "blockHoles.js is pure with no imports");
});

test("#5294 the pictures draw from that geometry (no second set of collars, no pins standing up from the top)", () => {
  const d = read("../src/components/DropDiagram.jsx"), p = read("../src/help/diagrams/pictures.jsx");
  assert.ok(!/holesOnFace|collarsOnTop|const COLLARS/.test(d + p), "the old per-picture face holes and top collars are gone");
  assert.match(d, /export const drillHolesOn = /);
  assert.match(d, /holes: \(id\) => <Block id=\{id\} after=\{drillHolesOn\(DROP_HOLES\)\} \/>/);
  assert.match(p, /drillHolesOn\(SUPPORT_HOLES\)/); assert.match(p, /drillHolesOn\(LANDS_HOLES\)/);
});

test("#5293 'Your data' on the 3D View's sample card starts open, below the samples; the Escape and Open handlers are untouched", () => {
  const e = read("../src/components/EmptyState.jsx");
  assert.match(e, /\{wide && children && <MoreFold summary=\{tr\("Your data"\)\} open /);
  assert.ok(e.indexOf("{wide && children && <MoreFold") > e.indexOf('className="ge-empty-actions"'), "it stays under the samples and their button");
  assert.ok(!/const wideActions = [^\n]*minHeight: 0/.test(e), "the table's block keeps a floor (filters, three rows, the button), so an open fold scrolls the card instead of overlapping them");
  const s = read("../src/modules/viewer/SampleList.jsx");
  assert.match(s, /data-sample-open=""/);
});
