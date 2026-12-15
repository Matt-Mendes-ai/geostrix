// TASKS.csv #5049 (Codex audit 35, GS-395) — a hole with no direction gives its downhole length: the CSV says so on its row, and the header
// and the figure say how many, instead of calling every value true thickness
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { sectionFrame, projectPierces, pierceRows } from "../src/lib/longSection.js";

const frame = sectionFrame([{ x: 0, y: 0, z: 0 }, { x: 0, y: 50, z: 0 }], { mode: "azimuth", azimuthDeg: 0 });
const hole = (hole_id, extra) => ({ hole_id, x: 0, y: 0, z: 0, thicknessM: 2, meanGrade: 3, ...extra });

test("each row's thickness says where it came from", () => {
  const east = { x: 1, y: 0, z: 0 };
  const pts = projectPierces([hole("A", { dir: east }), hole("B", { dir: null }), hole("C", { parts: [{ thicknessM: 1, sampledM: 1, share: 0.5, dir: east }, { thicknessM: 1, sampledM: 1, share: 0.5, dir: null }] }), hole("Z", { thicknessM: 0, dir: null })], frame, "true");
  const rows = pierceRows(pts, { gradeLabel: "g/t", gtLabel: "m.g/t", kind: pts.kind });
  assert.deepEqual(rows.map((r) => r.thickness_source), ["true", "downhole", "true and downhole", "true"]);
  assert.equal(pts.noDir, 2);
  assert.deepEqual(projectPierces([hole("B", { dir: null })], frame, "downhole").map((p) => p.source), ["downhole"]);
});

test("the CSV header and the figure's note count them", () => {
  const c = fs.readFileSync("src/components/LongSectionGT.jsx", "utf8");
  assert.match(c, /const fallbackNote = points\.noDir > 0 && used !== "downhole" \?/);
  assert.match(c, /thickness used: \$\{KIND_WORD\[used\]\}\$\{fallbackNote\}/);
  assert.match(c, /Not a resource estimate\.\$\{fallbackNote\}|\$\{fallbackNote\}\. Not a resource estimate\./);
});
