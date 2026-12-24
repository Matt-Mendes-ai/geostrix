// TASKS.csv #1393 — six small slips in the Geochem tools (review #1352, Silvertip)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const g = read("../src/modules/GeochemModule.jsx");

test("1: no lone '.' when nothing was counted; no 'see it' for an empty layer", () => {
  assert.match(g, /tr\(countList \? " \{v\}\.\{v2\}\{v3\} Screening level: protolith assumed\." : "\{v2\}\{v3\} Screening level: protolith assumed\."/);
  // #1800 — the 'see it' wording only when there are collars to draw on
  assert.match(g, /notice\(runs\.length \? \(collars\.length \? "Generated \{rows\} intervals[^"]*Switch to StrixViewer to see it\." : "Generated \{rows\} intervals[^"]*No collars are loaded[^"]*"\) \/\* #1800 \*\/ : "No interval was generated from \{n\} samples, so the \{v\} layer is empty\.\{detail\}"/);
});

test("2: Including rounds like the grade column; the count column says what it counts", () => {
  const b = read("../src/components/BestIntercepts.jsx");
  assert.match(b, /\$\{\+dg\(h\.avgGrade\)\.toPrecision\(4\)\} \$\{dispUnit\} \(/); // dg: #1680 (shown in % on request)
  assert.ok(b.includes('tr("Samples ≥ cut-off")') && !b.includes('{tr("Assay intervals")}'));
});

test("3: the log histogram's end labels in significant figures", () => {
  const s = read("../src/components/GradeStatistics.jsx");
  assert.match(s, /logScale \? \(v\) => String\(\+v\.toPrecision\(3\)\)/ /* #3576: the axis ticks, the ends among them */);
});

test("4: colour by element in the element's own unit", () => {
  assert.match(g, /const colorUnit = \(colorEl && elementUnits\[colorEl\]\) \|\| "ppm";/);
  assert.ok(!g.includes('valueIn(a, colorEl, "ppm", elementUnits)') && !g.includes('valueIn(sample, colorEl, "ppm", elementUnits)'));
  assert.match(g, /tr\("\{unit\} \(\{v\}\)", \{ unit: colorUnit/);
});

test("5: 'Sampling medium' listed once", () => {
  assert.match(read("../src/components/SurfaceAnomalyControls.jsx"), /gOpts\.filter\(\(o\) => o\.value !== "medium" \|\| \(cfg\.mode === "element" && cfg\.scheme === "threshold"\)(?: \|\| \(cfg\.mode === "element" && cfg\.scheme === "custom"\) \/\* #4846 — its blank is All samples \*\/)?\)/); // #4846: Custom's blank option is All samples, so it lists the medium
});

test("6: no-terrain messages name the offline route", () => {
  assert.ok(read("../src/components/CatchmentsPanel.jsx").includes("build one offline (Maps > Terrain > Terrain from points or contours…)"));
  assert.ok(read("../src/components/SurveyPlannerPanel.jsx").includes("build one offline from points or contours (Maps > Terrain)"));
});
