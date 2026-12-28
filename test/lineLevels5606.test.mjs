// TASKS.csv #5606 — a gridding result says when some survey lines stand off their neighbours (a levelling error)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { linesStandingOff, lineLevelNote } from "../src/lib/geophysLineLevels.js";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // #5947

// 13 east-west lines 100 m apart: a regional slope, an anomaly crossing lines 5-8, a little noise; `shift` moves whole lines
const survey = (shift = {}) => {
  const rows = [];
  for (let l = 0; l < 13; l++) for (let k = 0; k < 120; k++) {
    const x = k * 12.5 + (l % 3), y = l * 100;
    const body = 400 * Math.exp(-(((x - 700) / 150) ** 2) - ((y - 650) / 180) ** 2);
    rows.push({ x, y, line: `L${l}`, value: 55000 + 0.05 * y + body + 0.6 * Math.sin(k * 7 + l * 3) + (shift[l] || 0) });
  }
  return rows;
};

test("#5606 a clean survey, with a regional slope and an anomaly, names no line", () => {
  assert.equal(linesStandingOff(survey()), null);
});

test("#5606 shifted lines are named with their offsets, and the good lines beside them are not", () => {
  const found = linesStandingOff(survey({ 1: 35, 4: 35, 9: -35 }));
  assert.deepEqual(found.lines.map((l) => l.line), ["L1", "L4", "L9"]);
  assert.equal(found.total, 13);
  for (const [i, want] of [[0, 35], [1, 35], [2, -35]]) assert.ok(Math.abs(found.lines[i].offset - want) < 8, `${found.lines[i].offset}`);
});

test("#5606 a shifted outer line is found; the line beside an outer one does not make the outer one look shifted", () => {
  assert.deepEqual(linesStandingOff(survey({ 0: 35 })).lines.map((l) => l.line), ["L0"]);
  assert.deepEqual(linesStandingOff(survey({ 1: 35 })).lines.map((l) => l.line), ["L1"]);
});

test("#5606 the sentence; rows without lines say nothing", () => {
  assert.match(lineLevelNote(survey({ 4: 35 }), "nT"), /^ L4 \+3\d nT: off the neighbouring lines\. Levelling error unless/);
  assert.match(lineLevelNote(survey({ 4: 35, 9: -35 }), "nT"), /L4 \+3\d nT, L9 −3\d nT: off the neighbouring lines\. Levelling errors unless/);
  assert.equal(lineLevelNote(survey().map(({ line, ...r }) => r), "nT"), "");
  assert.match(geophysicsSource(), /potential \? lineLevelNote\(pts, /);
});

test("#5606 a shifted line over an anomaly is named, not its neighbours", () => {
  const rows = [];
  for (let l = 0; l < 13; l++) for (let k = 0; k < 80; k++) {
    const x = k * 12.5, y = l * 100;
    rows.push({ x, y, line: `L${l}`, value: 57000 + 0.05 * y + 400 * Math.exp(-(((x - 500) / 150) ** 2) - (((y - 650) / 180) ** 2)) + 0.6 * Math.sin(k * 7 + l * 3) + (l === 4 || l === 9 ? 35 : 0) });
  }
  assert.deepEqual(linesStandingOff(rows).lines.map((l) => l.line), ["L4", "L9"]);
});
