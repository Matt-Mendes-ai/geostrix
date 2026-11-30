// TASKS.csv #4208 / #4215 (Kendal review) — a trend 'from the grades' and a grade shell were driven by an element that is entirely below detection
// (thorium: every result '<'). Synthetic rows only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { belowDetection, mostlyBelowDetection, MOSTLY_BELOW } from "../src/lib/floorShare.js";
import { preferredElement } from "../src/lib/preferredElement.js";
import { belowCutoffText } from "../src/lib/belowDetectionText.js";

const rd = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
// Th: every result '<' at a 4 ppm limit (stored 2); Cu: real values; As: 3 of 10 flagged
const rows = Array.from({ length: 10 }, (_, i) => ({
  hole_id: "H1", from: i, to: i + 1,
  values: { Th: 2, Cu: 100 + i * 50, As: i < 3 ? 1 : 5 + i },
  qualifiers: { Th: "<", ...(i < 3 ? { As: "<" } : {}) },
}));

test("an element every result of which is flagged '<' is read as below detection, with its reported limit", () => {
  assert.deepEqual(belowDetection(rows, "Th"), { share: 1, dl: 4 });
  assert.equal(belowDetection(rows, "Cu"), null);
  assert.equal(belowDetection(rows, "As").share, 0.3);
});

test("mostlyBelowDetection keeps the elements at or above half, not a minority", () => {
  assert.equal(MOSTLY_BELOW, 0.5);
  const m = mostlyBelowDetection(rows, ["Th", "Cu", "As"]);
  assert.deepEqual([...m.keys()], ["Th"]);
  assert.equal(m.get("Th").dl, 4);
});

test("the default element passes over one that is mostly below detection, unless nothing else is left", () => {
  assert.equal(preferredElement(["Th", "Zr"], null, null), "Th"); // the first, as before
  assert.equal(preferredElement(["Th", "Zr"], null, null, new Set(["Th"])), "Zr");
  assert.equal(preferredElement(["Th", "Cu"], null, null, new Map([["Th", {}]])), "Cu");
  assert.equal(preferredElement(["Th"], null, null, new Set(["Th"])), "Th"); // nothing else: still a choice
  assert.equal(preferredElement(["Th", "Au"], null, "Th", new Set(["Th"])), "Au"); // not even the lead
});

test("wiring: the trend helper's elements and samples, the shell's default, its cut-off hint and its run notice read the same helper", () => {
  const mp = rd("../src/modules/viewer/ModellingPanes.jsx");
  assert.match(mp, /const shellBelow = useMemo\(\(\) => mostlyBelowDetection\(excludeQAQC\(shellAreaAssays\), shellSymbols,/);
  assert.match(mp, /const trendSymbols = useMemo\(\(\) => shellSymbols\.filter\(\(s\) => !shellBelow\.has\(s\)\)/);
  assert.match(mp, /if \(shellBelow\.has\(sym\)\) return null;/);
  assert.match(mp, /preferredElement\(shellSymbols, "gradeShell", shellLead, shellBelow\)/);
  assert.match(mp, /\.\.\.\(!ns && shellBelow\.get\(next\) \? \{ below: shellBelow\.get\(next\) \} : \{\}\)/);
  assert.match(rd("../src/modules/viewer/panes/SettingsPane.jsx"), /sampleElements=\{trendSymbols\}[\s\S]*sampleElements=\{trendSymbols\}/);
  assert.match(rd("../src/modules/viewer/panes/GradeShellPane.jsx"), /shellBelow\?\.get\(sym\) && Number\.isFinite\(numericCutoff\) && numericCutoff <= shellBelow\.get\(sym\)\.dl && <div role="status" data-below-detection[^>]*>\{belowCutoffText\(sym, shellBelow\.get\(sym\), numericCutoff,/); // a visible line under the share, not the question's tooltip
  assert.match(rd("../src/modules/viewer/modellingRuns.js"), /belowCutoffText\(symbol, belowDl, numericCutoff, unitL\)/);
  assert.equal((rd("../src/lib/belowDetectionText.js").match(/are below detection/g) || []).length, 1, "the sentence is written once");
  assert.equal(belowCutoffText("Th", { share: 1, dl: 4 }, 2, "ppm"), "100% of the Th results are below detection (limit 4 ppm): a cut-off of 2 ppm is at or below that limit, so it is not a grade. Choose another element, or type a cut-off above the limit.");
  const runs = rd("../src/modules/viewer/modellingRuns.js");
  assert.match(runs, /belowDl\.share >= MOSTLY_BELOW && belowDl\.dl != null && numericCutoff <= belowDl\.dl/);
});
