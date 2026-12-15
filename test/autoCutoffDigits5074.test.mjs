// TASKS.csv #5074 (Codex audit 37, GS-420) — the cut-off was rounded to two figures after the split was found: forty grades of 1.001 + i/100000 gave
// 1.0 (every sample above it) and the same from 1.07 gave 1.1 (none above), and the message then said one hole qualified. The cut-off now keeps as
// many figures as the split needs (two or more), the text shows them, and the holes above are counted from it. Synthetic grades.
import test from "node:test";
import assert from "node:assert/strict";
import { autoGradeShell } from "../src/lib/auto/autoGradeShell.js";

const HOLES = ["DH-23-001", "DH-23-002", "DH-23-003", "DH-23-004"];
const collars = HOLES.map((hole_id, i) => ({ hole_id, x: (i % 2) * 100, y: Math.floor(i / 2) * 100, z: 500 }));
const samples = (start) => Array.from({ length: 40 }, (_, i) => ({ hole_id: HOLES[i % 4], from: i, to: i + 1, value: start + i / 100000 }));

for (const start of [1.001, 1.07]) test(`grades from ${start}: both groups survive the rounding, and the text and the hole count agree with it`, () => {
  const s = samples(start), r = autoGradeShell({ collars, samples: s, unit: "ppm" });
  assert.equal(r.ok, true, JSON.stringify(r.verdict));
  const c = r.values.cutoff, above = s.filter((x) => x.value >= c);
  assert.ok(above.length > 0 && above.length < s.length, `cut-off ${c}: ${above.length} of ${s.length} above`);
  assert.equal(r.values.holesAbove, new Set(above.map((x) => x.hole_id)).size);
  const shown = Number(r.reasons.find((x) => x.field === "cutoff").text.match(/Cut-off ([\d.]+)/)[1]);
  assert.equal(s.filter((x) => x.value >= shown).length, above.length, `the text's ${shown} splits as ${c} does`);
});

test("an ordinary split still reads two figures", () => {
  const s = Array.from({ length: 40 }, (_, i) => ({ hole_id: HOLES[i % 4], from: i, to: i + 1, value: i < 24 ? 0.3 + i / 100 : 4 + i / 10 }));
  const c = autoGradeShell({ collars, samples: s, unit: "ppm" }).values.cutoff;
  assert.equal(String(c).replace(/^0\./, "").replace(".", "").replace(/^0+/, "").length <= 2, true, String(c));
});
