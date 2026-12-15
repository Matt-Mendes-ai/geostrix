// TASKS.csv #5138 (audit 40, GS-475) — a unit switch put ppb totals under percent headings: the memoized number formats and the Total per hole rows were keyed on `pct`,
// a boolean ("the grades are shown converted"), so ppb -> % (converted before and after) left it true, nothing recomputed, and 5,000,000 sat under a "%" heading. Whatever a memo
// converts with dg() is keyed on the unit the grades are shown in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const s = readFileSync(new URL("../src/components/BestIntercepts.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("every memo that converts with dg() is keyed on the unit shown, not on a converted-or-not flag", () => {
  const memos = s.split("\n").filter((l) => /useMemo\(/.test(l) && /\bdg\(/.test(l));
  assert.ok(memos.length >= 4, "the grade decimals, grade x length, the extras and the per-hole rows are memos over dg()");
  for (const l of memos) {
    const deps = l.slice(l.lastIndexOf("}, [") >= 0 ? l.lastIndexOf("}, [") : l.lastIndexOf(", ["));
    assert.match(deps, /\bdispUnit\b/, `deps carry the unit shown: ${l.slice(0, 90)}`);
  }
  const holeRows = s.slice(s.indexOf("const holeRows = useMemo"), s.indexOf("const hv = useVirtualRows"));
  assert.match(holeRows, /\[perHole, results, [^\]]*\bdispUnit\b/, "the Total per hole rows too");
});
