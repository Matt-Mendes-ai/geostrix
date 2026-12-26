// TASKS.csv #5836, #5837, #5843 (review of the changes since v0.2.44) — three small slips in the layer windows.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("#5836 the Style window's notes line up with its rows: no margin for a heading column that is gone", () => {
  assert.match(read("src/components/LayerStyleModal.jsx"), /const lbl = \{[^\n]*width: "100%" \}/, "the headings are over the controls");
  for (const f of ["MineralSlicesRow", "WidthByRow", "CustomBarRow", "FlagBarsRow"]) for (const m of read(`src/components/${f}.jsx`).matchAll(/margin(Left|InlineStart)?: ("[^"]*"|\d+)/g)) {
    const side = m[1] ? m[2].replace(/"/g, "") : m[2].replace(/"/g, "").split(" ")[3] ?? "0";
    assert.ok(parseFloat(side) <= 20, `${f}: ${m[0]}`);
  }
});
