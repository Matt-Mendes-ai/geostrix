// TASKS.csv #5836, #5837, #5843 (review of the changes since v0.2.44) — three small slips in the layer windows.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { inspectorColumns } from "../src/lib/inspectorColumns.js";

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("#5836 the Style window's notes line up with its rows: no margin for a heading column that is gone", () => {
  assert.match(read("src/components/LayerStyleModal.jsx"), /const lbl = \{[^\n]*width: "100%" \}/, "the headings are over the controls");
  for (const f of ["MineralSlicesRow", "WidthByRow", "CustomBarRow", "FlagBarsRow"]) for (const m of read(`src/components/${f}.jsx`).matchAll(/margin(Left|InlineStart)?: ("[^"]*"|\d+)/g)) {
    const side = m[1] ? m[2].replace(/"/g, "") : m[2].replace(/"/g, "").split(" ")[3] ?? "0";
    assert.ok(parseFloat(side) <= 20, `${f}: ${m[0]}`);
  }
});

test("#5837 every heading the Layer inspector can show is translated", () => {
  const row = { hole_id: "SYN-1", from: 1, to: 2, value: "A", intensity: "4", alpha: 40, extra: 3, description: "text" };
  const labels = new Set(["litho", "structure", "geotech"].flatMap((k) => inspectorColumns(k, [row]).map((c) => c.label)));
  assert.ok(labels.has("Extra"));
  for (const l of ["es", "pt", "fr", "ar"]) {
    const words = JSON.parse(read(`src/locales/${l}.json`));
    for (const h of labels) if (!/^[αβ%]$/.test(h)) assert.ok(words[h], `${l}: ${h}`);
  }
});

test("#5843 the Style window's ? is the size of the other windows'", () => {
  assert.match(read("src/components/StepDialog.jsx"), /className="gs-btn gs-btn--icon" aria-label=\{tr\("Help"\)\}/);
  assert.match(read("src/components/LayerStyleModal.jsx"), /className="gs-btn gs-btn--icon"[^\n]{0,60} aria-label=\{tr\("Help"\)\}/);
});
