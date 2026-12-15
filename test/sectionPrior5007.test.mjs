// TASKS.csv #5007 (Codex audit 33, GS-354) — the most likely line of an alpha-only pick on a section took its prior (the mean pole of oriented
// picks) from EVERY structure row, before the hole and visibility filters, and from all types when its own type had none: a hidden reading in a
// hole off the section could reverse the suggested dip (alpha 30 in a vertical hole on a north section: +60 with a prior of 60/000, -60 with
// 60/180). The prior is now the oriented readings of the same type that the section itself draws (its holes, visible); none -> the middle of
// the fan, as its label says. Synthetic holes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sectionPriorFor, alphaOnlyFan } from "../src/lib/sectionStructures.js";

const ori = (hole_id, value, dip, azimuth) => ({ hole_id, value, dip, azimuth, depth: 10 });
const onSection = (s) => s.hole_id !== "DH-23-009"; // the section draws every hole but DH-23-009

test("a hidden or off-section reading does not change the suggested line; a visible same-type one does", () => {
  const local = [ori("DH-23-001", "Vein", 60, 0), ori("DH-23-002", "Vein", 61, 2), ori("DH-23-003", "Vein", 59, 358)];
  const likely = (rows, eligible = onSection) => alphaOnlyFan(30, 0, 90, 0, sectionPriorFor(rows, eligible)("Vein"))?.likely;
  const base = likely(local);
  assert.ok(base > 0, `local prior dips north: ${base}`);
  const far = [ori("DH-23-009", "Vein", 60, 180), ori("DH-23-009", "Vein", 60, 181), ori("DH-23-009", "Vein", 60, 179), ori("DH-23-009", "Vein", 61, 180)];
  assert.equal(likely([...local, ...far]), base, "a hole off the section");
  const hidden = far.map((s) => ({ ...s, hole_id: "DH-23-004", hidden: true }));
  assert.equal(likely([...local, ...hidden], (s) => onSection(s) && !s.hidden), base, "hidden readings");
});

test("no oriented reading of the type on the section: no prior (the fan's middle), never another type's", () => {
  const rows = [ori("DH-23-001", "Fault", 60, 180), ori("DH-23-002", "Fault", 60, 181), ori("DH-23-003", "Fault", 60, 179)];
  assert.equal(sectionPriorFor(rows, onSection)("Vein"), null);
  assert.equal(alphaOnlyFan(30, 0, 90, 0, null).likelyFrom, "fan");
});

test("wired: the section payload takes its prior from the readings it draws", () => {
  const p = readFileSync(new URL("../src/modules/viewer/sectionPayload.js", import.meta.url), "utf8");
  assert.match(p, /const priorFor = sectionPriorFor\(rows, \(s\) => holeIds\.has\(s\.hole_id\) && isRowVisible\("structure", s\)\);/);
  assert.doesNotMatch(p, /priorAll/);
});
