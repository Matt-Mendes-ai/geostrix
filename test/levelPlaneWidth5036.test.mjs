// TASKS.csv #5036 (Codex audit 35, GS-382) — a level plane has no horizontal crossing width: sin(dip) was held at 1 degree, so 2 m true on a
// flat bed was printed as 114.6 m horizontal
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { sectionFrame, thicknesses, projectPierces, pierceRows, hasHorizontalWidth } from "../src/lib/longSection.js";

const down = { x: 0, y: 0, z: -1 };
const at = (hole_id, x, y, z = 100) => ({ hole_id, x, y, z, thicknessM: 2, meanGrade: 3, dir: down });
const flat = [at("A", 0, 0), at("B", 50, 0), at("C", 0, 50)];

test("three points at one elevation: a plane dipping 0 has a true thickness and no horizontal one", () => {
  const f = sectionFrame(flat, { mode: "fit" });
  assert.ok(f.dip < 0.01, String(f.dip));
  assert.equal(hasHorizontalWidth(f), false);
  const t = thicknesses(2, down, f);
  assert.ok(Math.abs(t.true - 2) < 1e-9); assert.equal(t.horizontal, null);
});

test("asked for horizontal on it: the section is drawn in true thickness, not downhole and not 114 m", () => {
  const f = sectionFrame(flat, { mode: "fit" });
  const pts = projectPierces(flat, f, "horizontal");
  assert.equal(pts.kind, "true"); assert.equal(pts.noDir, 0);
  assert.ok(pts.every((p) => Math.abs(p.thick - 2) < 1e-9 && p.horizontal === null), JSON.stringify(pts.map((p) => p.thick)));
  assert.equal(pierceRows(pts, { gradeLabel: "g/t", gtLabel: "m.g/t", kind: pts.kind })[0].horizontal_m, "");
});

test("a 30 degree plane: horizontal is twice the true thickness", () => {
  const z = (x) => 100 - x * Math.tan(Math.PI / 6);
  const dipping = [at("A", 0, 0, z(0)), at("B", 50, 0, z(50)), at("C", 0, 50, z(0)), at("D", 50, 50, z(50))];
  const f = sectionFrame(dipping, { mode: "fit" });
  assert.ok(Math.abs(f.dip - 30) < 0.01); assert.equal(hasHorizontalWidth(f), true);
  const t = thicknesses(2, down, f);
  assert.ok(Math.abs(t.horizontal - t.true / 0.5) < 1e-6);
  assert.equal(projectPierces(dipping, f, "horizontal").kind, "horizontal");
});

test("the long section offers no horizontal thickness on a level plane", () => {
  const c = fs.readFileSync("src/components/LongSectionGT.jsx", "utf8");
  assert.match(c, /disabled=\{k === "horizontal" && level\}/);
  assert.match(c, /const used = level && kind === "horizontal" \? "true" : kind;/);
});
