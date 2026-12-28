// TASKS.csv #5937 (Codex usability review) — a hole's name in Best intercepts was plain text: back to the viewer, filter by hand. A click shows that
// hole alone in the 3D View; the user's own checked holes are kept and can be put back.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { showHoleAlone, holesToPutBack } from "../src/lib/viewer/showHole.js";

const collars = ["A", "B", "C", "D"].map((hole_id) => ({ hole_id }));
const shown = (v) => collars.filter((c) => v[c.hole_id] !== false).map((c) => c.hole_id);
const read = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("one click shows the hole alone, also one that was unchecked; the user's holes come back as they were", () => {
  const mine = { C: false, D: false };
  const r = showHoleAlone(collars, mine, "D");
  assert.deepEqual(shown(r.visible), ["D"]);
  assert.equal(r.back.visible, mine);
  assert.equal(holesToPutBack(collars, r.visible, r.back), 2);
  assert.deepEqual(mine, { C: false, D: false }, "nothing is written to it");
});

test("a second and a third link still keep the user's own holes, not the hole of the link before", () => {
  const mine = { D: false };
  let r = showHoleAlone(collars, mine, "A");
  r = showHoleAlone(collars, r.visible, "B", r.back);
  r = showHoleAlone(collars, r.visible, "B", r.back);
  assert.deepEqual(shown(r.visible), ["B"]);
  assert.equal(r.back.visible, mine);
  assert.equal(holesToPutBack(collars, r.visible, r.back), 3);
});

test("no button when 'Show all' does the same, or once the user has checked other holes; those are then the ones kept", () => {
  const all = showHoleAlone(collars, {}, "A");
  assert.equal(holesToPutBack(collars, all.visible, all.back), 0);
  const r = showHoleAlone(collars, { D: false }, "A"), changed = { ...r.visible, C: true };
  assert.equal(holesToPutBack(collars, changed, r.back), 0);
  assert.equal(showHoleAlone(collars, changed, "B", r.back).back.visible, changed);
  const one = showHoleAlone(collars, { B: false, C: false, D: false }, "A");
  assert.equal(holesToPutBack(collars, one.visible, one.back), 0, "the same hole was already alone");
  assert.equal(holesToPutBack(collars, {}, null), 0);
});

test("the table's hole names are buttons, in both tables; the note over the view puts the holes back and frames them", () => {
  const b = read("components/BestIntercepts.jsx"), n = read("modules/viewer/HiddenHolesNote.jsx"), v = read("modules/ViewerModule.jsx");
  assert.match(b, /holeDepth\.has\(id\) \? <button [^>]*title=\{tr\("Show in the 3D view"\)\} onClick=\{\(\) => \{ onClose\(\); goToModule\("viewer"\); requestModuleAction\("show-hole", \{ holeId: id \}\); \}\}>\{id\}<\/button> : id\)/);
  assert.equal(b.split("{holeLink(").length - 1, 2);
  assert.match(n, /useModuleAction\(\["show-hole"\], .*zoomToHole\(holeId\)/);
  assert.match(n, /\{mine > 0 && <button [^>]*data-holes-back=""/);
  assert.match(n, /frameShown\(\); setVisibleHoles\(back\.visible\)/);
  assert.match(n, /gridTemplateColumns: "minmax\(312px, 1fr\) /, "beside the scale bar in a narrow view, not over it");
  assert.match(v, /zoomToHole=\{zoomToHole\} frameShown=\{\(\) => \{ framePendingRef\.current = true; \}/);
  assert.ok(n.indexOf("useModuleAction([") < n.indexOf("return null"), "the request is heard while no hole is hidden");
});
