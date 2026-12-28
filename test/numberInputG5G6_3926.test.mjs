// TASKS.csv #3926 — the comma-friendly NumberInput rollout, groups G5 (mine design and economics) and G6 (layout, page and appearance): every number box
// in these files reads '0,05' as 0.05 (components/NumberInput.jsx, lib/parseDecimal.js). Source checks per file, plus the adapter's round trip.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseDecimal } from "../src/lib/parseDecimal.js";

const rd = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const FILES = {
  // G5
  "components/PitShellPane.jsx": 11, "components/DesignLinesPane.jsx": 7, "components/DesignStringsPane.jsx": 4, "components/PitDesignPane.jsx": 3,
  "components/StopesPane.jsx": 3, "components/NestedPitsPane.jsx": 2, "components/DumpPane.jsx": 1,
  // G6
  "modules/LayoutModule.jsx": 24, "components/DatabaseConnectModal.jsx": 1, "components/DrillPlanColourControls.jsx": 1,
  "modules/viewer/CollarSizeControl.jsx": 1, "modules/viewer/TubeSizeControl.jsx": 1,
};
const TILES = new Set(["modules/LayoutModule.jsx", "components/DrillPlanColourControls.jsx"]); // #5779 — their boxes are NumBox (layoutPanelParts.jsx), NumberInput with its unit inside
const tags = (s) => [...s.matchAll(/<(?:NumberInput|NumBox)\b[\s\S]*?\/>/g)].map((m) => m[0]);

test("no browser number box is left in G5 and G6; each file imports NumberInput and has its boxes", () => {
  let total = 0;
  for (const [f, n] of Object.entries(FILES)) {
    const s = rd(f);
    assert.doesNotMatch(s, /type="number"/, f);
    if (TILES.has(f)) assert.match(s, /^import \{[^}]*\bNumBox\b[^}]*\} from "\.[./a-z]*\/layoutPanelParts\.jsx";/m, f);
    else assert.match(s, /^import NumberInput from "(\.\/|\.\.\/components\/|\.\.\/\.\.\/components\/)NumberInput\.jsx"; \/\/ TASKS\.csv #3926$/m, f);
    assert.equal(tags(s).length, n, f);
    total += n;
  }
  assert.equal(total, 24 + 35); // Layout's X, Y, W and H (a legend's too) are PlaceCard's, one box each
  const parts = rd("components/layoutPanelParts.jsx");
  assert.match(rd("components/tileRows.jsx"), /export const NumBox = \([^\n]*<NumberInput \{\.\.\.box\} \/>/);
  assert.match(parts, /: <NumberInput step="0\.1" aria-label=\{name\} placeholder=\{tr\("auto"\)\} \{\.\.\.box\} \/>/);
});

test("each box hands its number to the pane: through asEvent (the pane reads e.target.value) or a (v) => handler; no step 'any' for the arrow keys", () => {
  for (const f of Object.keys(FILES)) {
    for (const t of tags(rd(f))) {
      assert.match(t, /onChange=\{(asEvent\(|\(v\) => )/, `${f}: ${t.slice(0, 90)}`);
      assert.doesNotMatch(t, /step="any"|defaultValue|onBlur=/, `${f}: ${t.slice(0, 90)}`);
    }
  }
});

test("the adapter: '0,05' and '0.05' reach the pane as the same text; an emptied box as ''", () => {
  const src = rd("components/PitShellPane.jsx");
  const line = src.match(/^const asEvent = .*$/m)[0];
  const asEvent = new Function(`${line.replace("const asEvent =", "return")}`)();
  const got = [];
  const set = (e) => got.push(e.target.value);
  for (const typed of ["0,05", "0.05", "1,5", ""]) { const r = parseDecimal(typed); asEvent(set)(r.empty ? null : r.value); }
  assert.deepEqual(got, ["0.05", "0.05", "1.5", ""]);
  assert.equal(parseDecimal("1.234,5").ok, false); // refused, never guessed
});

test("blank keeps its meaning only where a pane gives it one; elsewhere an emptied box goes back to its value", () => {
  const L = rd("modules/LayoutModule.jsx");
  const allow = tags(L).filter((t) => /allowEmpty/.test(t));
  assert.equal(allow.length, 4); // threshold, a plan's grid (auto), a view's grid (auto), fixed plot scale (free)
  for (const t of allow) assert.match(t, /e\.target\.value === ""|const n = v \|\| 0|utmGridStep: Number\(e\.target\.value\) \|\| 0/);
  assert.match(L, /const free = \(k, name, key, min\) => \(\{ [^\n]*allowEmpty: true/); // a legend's W and H (auto)
  assert.doesNotMatch(rd("modules/viewer/CollarSizeControl.jsx"), /allowEmpty/);
  assert.doesNotMatch(rd("modules/viewer/TubeSizeControl.jsx"), /allowEmpty/);
  // the design cells still commit on leaving, and a refused number puts the stored one back (#1363)
  for (const f of ["components/DesignLinesPane.jsx", "components/DesignStringsPane.jsx"]) assert.match(rd(f), /onChange=\{\(v\) => \{ if \(v !== \(value \?\? null\) && onCommit\(v\) === false\) setReset\(\(k\) => k \+ 1\); \}\}/);
  // a typed fixed plot scale still rescales the viewport when it is committed (#1007)
  assert.match(L, /onChange=\{\(v\) => \{ [^\n]*const n = v \|\| 0, s = n && scaleFromPrinted\(n\); if \(s > 0 && sel\.capturedFixedScale !== s\) onRescale\(s\);/); // #5608: typed as printed
});

test("a full-row box (style width 100%) fills its row again: the wrapper becomes a full-width block; any other box stays inline; wrapStyle still wins", () => {
  const n = rd("components/NumberInput.jsx");
  assert.match(n, /const fullRow = style\?\.width === "100%";/);
  // the wrapper's style as NumberInput builds it, evaluated for the three cases
  const expr = n.match(/<span style=\{(\{ display: fullRow[^\n]*?\})\}>/)[1];
  const wrap = (style, wrapStyle = null) => new Function("style", "wrapStyle", `const fullRow = style?.width === "100%", own = {}; return (${expr});`)(style, wrapStyle);
  assert.deepEqual(wrap({ width: "100%" }), { display: "flex", flexDirection: "column", gap: 2, width: "100%" });
  assert.deepEqual(wrap({ width: 46 }), { display: "inline-flex", flexDirection: "column", gap: 2 });
  assert.deepEqual(wrap({ width: "100%" }, { flex: 1, width: "auto" }), { display: "flex", flexDirection: "column", gap: 2, width: "auto", flex: 1 });
  assert.match(rd("styles/app.css"), /\.tl-box input \{ width: 100%;/); // #5779 — a NumBox fills its frame
});
