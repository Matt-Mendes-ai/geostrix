// TASKS.csv #4309 (re-test of #3197) — the surface-sample import stored ppm under a _pct name as per cent with no word: it runs the assay dialog's check
// and shows the same line and button. Synthetic rows only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { percentColumnsReadingPpm } from "../src/lib/percentAsPpm.js";
import { pickElementColumns } from "../src/lib/geochem.js";

const rd = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
// 60 rock samples: Cu_pct holds ppm, Fe_pct real per cent
const rows = Array.from({ length: 60 }, (_, i) => ({ sampleid: `T${i}`, easting: String(1000 + i), northing: String(2000 + i), Cu_pct: String(400 + i * 37), Fe_pct: String(3 + (i % 8)) }));

test("a surface file's Cu_pct holding ppm is flagged, Fe_pct holding real per cent is not", () => {
  const els = pickElementColumns(["Cu_pct", "Fe_pct"], rows).map((e) => ({ ...e, checked: true }));
  assert.deepEqual(els.map((e) => `${e.symbol}:${e.unit}`).sort(), ["Cu:%", "Fe:%"]);
  assert.deepEqual(percentColumnsReadingPpm(rows, els).map((f) => f.header), ["Cu_pct"]);
  assert.deepEqual(percentColumnsReadingPpm(rows, els.map((e) => (e.symbol === "Cu" ? { ...e, unit: "ppm", unitChosen: true } : e))), [], "gone once the user takes ppm");
});

test("the surface dialog runs the shared check on the ticked elements, shows the shared line, and says so on the first steps too", () => {
  const s = rd("../src/components/SurfaceImportModal.jsx");
  assert.match(s, /percentColumnsReadingPpm\(modal\.allRows \|\| \[\], modal\.elements\.filter\(\(e\) => e\.checked\)\)/);
  assert.match(s, /<AssayImportPercentNote list=\{pctAsPpm\} onUse=\{\(syms\) => setUnits\(syms, "ppm"\)\} \/>/);
  assert.match(s, /svOver\.length > 0 \|\| pctAsPpm\.length > 0 \? tr\("One thing needs a look before you import\."\)/); // #5779: beside Import, on the one screen
  assert.match(s, /unit, unitChosen: true/);
  assert.match(rd("../src/components/AssayImportPercentNote.jsx"), /Read these \{n\} as ppm/);
  assert.doesNotMatch(rd("../src/components/AssayImportModal.jsx"), /Pick ppm if right/, "written once");
});
