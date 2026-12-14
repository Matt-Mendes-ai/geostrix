// TASKS.csv #4926 (audit 28, GS-278) — at the audit's commit the biplot's limits spread every score into Math.min / Math.max, which
// overflows the call stack at about 200,000 samples. Fixed by #4624 (biplotExtent loops; biplotDots thins the drawn dots above 5,000);
// this pins it at 1,000,000 scores, the drawn dots bounded and the lone outlier among them. Synthetic scores.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { biplotExtent, biplotDots } from "../src/lib/geochemDomains.js";

test("a million scores: finite limits, a bounded number of dots, the outlier drawn", () => {
  const scores = Array.from({ length: 1_000_000 }, (_, i) => [Math.sin(i) * 3, Math.cos(i * 0.7) * 2]);
  scores[777777] = [90, -60];
  const e = biplotExtent(scores);
  assert.ok(Object.values(e).every(Number.isFinite));
  assert.ok(e.x1 >= 90 && e.y0 <= -60);
  const X = (v) => 30 + ((v - e.x0) / (e.x1 - e.x0)) * 360, Y = (v) => 290 - ((v - e.y0) / (e.y1 - e.y0)) * 260;
  const dots = biplotDots(scores, scores.map((_, i) => i % 4), X, Y);
  assert.ok(dots.length < 60000, `${dots.length} dots`);
  assert.ok(dots.includes(777777));
});

test("the panel spreads no score array", () => {
  const p = fs.readFileSync(new URL("../src/components/DomainsPanel.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(p, /\.\.\.(xs|ys|sc|scores)\b/);
  assert.doesNotMatch(p, /Math\.(min|max)\(\s*\.\.\./);
});
