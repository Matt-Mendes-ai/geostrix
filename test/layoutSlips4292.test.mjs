// TASKS.csv #4292 (Kendal review, Layout) — small slips: (3) a table sent to an empty starter page sat at x 116 mm (it was placed around the
// starter's scale bar, which a table then removes), (4) 'Rows 5–5 of 5', (8) 'az 268°' for 267.5°, (9) the page bar's notice ran past the
// window, (10) 'Exo' for 'Exo 2' at a larger text size, (11) the first screen's disabled sheets said why only in a tooltip. Synthetic only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { interceptTablePlan } from "../src/lib/interceptTable.js";
import { dropIdleStarterMapFurniture } from "../src/lib/layoutLinks.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const page = { w: 1123, h: 794 };

test("#4292 (3) a table on the starter page is placed as if the bar and arrow it removes were gone", () => {
  const starter = [{ id: "title", type: "title", x: 40, y: 30, w: 600, text: "{project}" }, { id: "north", type: "north", x: 1000, y: 40 }, { id: "scale", type: "scale", x: 40, y: 681, meters: 100 }];
  const after = dropIdleStarterMapFurniture([...starter, { id: "__table", type: "table" }]).els.filter((e) => e.id !== "__table");
  assert.deepEqual(after.map((e) => e.id), ["title"]);
  const planned = interceptTablePlan(after, page, { total: 60, w: 630 });
  assert.ok(planned.x <= 60, String(planned.x));
  assert.match(read("../src/components/BestIntercepts.jsx"), /let plan = interceptTablePlan\(dropIdleStarterMapFurniture\(\[\.\.\.layoutElements, \{ id: "__table", type: "table" \}\]\)\.els\.filter\(\(e\) => e\.id !== "__table"\)/);
});

test("#4292 (4) (8) (9) (10) (11) the words and the room", () => {
  const m = read("../src/modules/LayoutModule.jsx");
  assert.match(m, /sl\.total && sl\.start \+ 1 === sl\.end \? tr\("Row \{a\} of \{n\}", \{ a: sl\.end, n: sl\.total \}\)/);
  assert.match(m, /tr\("No map here: the starter scale bar and north arrow were removed \(Undo restores them\)\."\)/);
  assert.ok(!m.includes("This sheet holds no map"));
  assert.match(m, /flexWrap: "wrap" \/\* #4292 \(10\)[^\n]*\n\s*<label style=\{\{ fontSize: "var\(--font-size-base\)", color: "var\(--color-text-secondary\)", flex: "1 1 9em" \}\}>\{tr\("Typeface"\)\}/);
  for (const need of ["Needs collars", "Needs a section", "Needs a strip log", "Needs a table"]) {
    assert.ok(m.includes(`need: "${need}"`), need);
    for (const lg of ["es", "pt", "fr", "ar"]) assert.ok(JSON.parse(read(`../src/locales/${lg}.json`))[need], `${lg}: ${need}`);
  }
  assert.match(read("../src/components/LayoutStartCard.jsx"), /\{s\.disabled && s\.need && <span[^>]*>\{tr\(s\.need\)\}<\/span>\}/);
  assert.match(read("../src/modules/ViewerModule.jsx"), /`Section \$\{\+g\.azimuth\.toFixed\(1\)\}° at /);
  assert.match(read("../src/lib/mcpActions.js"), /`Section \$\{\+g\.azimuth\.toFixed\(1\)\}° at /);
  assert.equal(`${+(267.5).toFixed(1)}°`, "267.5°");
  assert.equal(`${+(268).toFixed(1)}°`, "268°");
});
