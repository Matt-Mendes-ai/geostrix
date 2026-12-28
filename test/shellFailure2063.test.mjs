// TASKS.csv #2063 (review #2013, Woodjam) — an empty grade shell says how many composites passed the cutoff, how many cells were
// estimated and the highest, and points at Min holes when it is above 1; a smaller cell is not suggested when the budget chose it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const r = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the failure carries the facts and the advice that fits the run", () => {
  const at = r.indexOf("if (!mc.faces.length) {\n          let hi = -Infinity;");
  assert.ok(at > 0);
  const block = r.slice(at, r.indexOf("        }\n", at));
  assert.match(block, /\{above\} composite\(s\) are at or above the cut-off; \{e\} grid cell\(s\) were estimated, the highest at \{hi\} \{unit\}\./);
  // above-cutoff cells with nothing to close against (the live run: 36 cells, the highest 8,330 ppm, 'never crosses' was wrong)
  assert.match(block, /const isolated = hi >= numericCutoff && !numericCloseShell;/);
  assert.match(block, /isolated \? tr\("No \{symbol\} shell at \{numericCutoff\} \{unit\}: the grid has no surface to extract\."/);
  assert.match(block, /: mh > 1\n\s+\? tr\("Try Min holes 1 \(one hole\x27s grade, flagged in the result\) or a wider search: with Min holes \{k\}/ /* #3899: the action first */);
  assert.match(block, /cellRefit \? tr\("Try a lower cut-off or a larger search radius\."\)/);
  const c = readFileSync(new URL("../src/lib/viewer/shellCell.js", import.meta.url), "utf8"); // #5932: the run's choice of cell, moved there
  assert.match(c, /cs = fit; blocks = blocksOf\(cs\); cellRefit = true;/);
});
