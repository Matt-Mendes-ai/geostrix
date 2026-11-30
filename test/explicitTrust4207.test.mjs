// TASKS.csv #4207 (Kendal review) — a surface through 5 picks, two pairs of them 5 m and 18 m apart (holes from one pad), missed each pick by 131 m RMS when left
// out, for picks spanning 72 m of elevation, and that sentence was only in the status line's tooltip; nothing said the close pairs tilted it. Now both are in the
// pane's short status. Synthetic picks. (A surface that follows the terrain at a depth below it is a separate feature, not in this row.)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fitExplicitSurface, explicitTrustNotes } from "../src/lib/explicitSurface.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// three pads 500-900 m apart: two of them drilled twice, the pairs 5 m and 18 m apart and 4 m / 2 m different in height
const picks = [
  { x: 0, y: 0, z: 551, src: "pick" }, { x: 5, y: 0, z: 547, src: "pick" },
  { x: 900, y: 300, z: 484, src: "pick" }, { x: 912, y: 313, z: 482, src: "pick" },
  { x: 400, y: 700, z: 554, src: "pick" },
];

test("#4207 the inputs' relief and the close pairs are measured; the notes say what they mean", () => {
  const res = fitExplicitSurface(picks, { resolution: 40 });
  const q = res.quality;
  assert.ok(Math.abs(q.reliefM - 72) < 1, String(q.reliefM));
  assert.deepEqual([q.closePairs.n, Math.round(q.closePairs.maxDzM)], [2, 4]);
  assert.ok(q.closePairs.withinM >= 20);
  const notes = explicitTrustNotes(q);
  assert.match(notes.at(-1), /^2 pair\(s\) of picks lie within \d+ m of each other and differ by up to 4\.0 m in height, which tilts the surface between them: average each pair, or drop one\.$/);
  // the leave-one-out sentence when the miss passes the relief (the run's own numbers, as the review's 131 m against 72 m)
  assert.deepEqual(explicitTrustNotes({ looRmsM: 131.29, reliefM: 72.03 }), ["Each input predicted from the others misses by 131.3 m RMS, more than the inputs' own relief (72 m): they do not fix the surface between them."]);
  assert.deepEqual(explicitTrustNotes({ looRmsM: 4.2, reliefM: 72 }), []);
  assert.deepEqual(explicitTrustNotes({ looRmsM: 4, reliefM: 1 }), [], "a miss under 5 m is not said, whatever the relief");
});

test("#4207 picks far apart, or at one height, are no close pair", () => {
  const far = fitExplicitSurface([{ x: 0, y: 0, z: 10, src: "pick" }, { x: 300, y: 0, z: 20, src: "pick" }, { x: 0, y: 300, z: 15, src: "pick" }, { x: 300, y: 300, z: 30, src: "pick" }, { x: 3, y: 0, z: 10.5, src: "pick" }], { resolution: 30 });
  assert.equal(far.quality.closePairs, undefined);
});

test("#4207 the pane's short status carries the notes, not only its tooltip", () => {
  const p = read("../src/components/ExplicitSurfacePanel.jsx");
  assert.ok(p.includes("const trust = explicitTrustNotes(q).map((s) => ` ${s}`).join(\"\");"));
  assert.ok(p.includes("{ p: Math.round(q.beyondPct) })}` + trust;"));
  assert.ok(p.includes("text: first + loo + trust + beyond"));
});
